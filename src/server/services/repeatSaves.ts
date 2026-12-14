import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { aggraverLEffet, effectFromRow, effectToRow, effectsDueForRepeatSave, rollRepeatSave, type ActiveDurableEffect } from "@/src/core/rules/durableEffects";
import { ABILITY_LABELS } from "@/src/core/rules/abilities";
import { listFeatureEffectsForBearers, updateFeatureEffect } from "@/src/server/repos/activeEffects";
import { listCampaignCharacters } from "@/src/server/repos/campaigns";
import { updateCombatParticipant, type CombatParticipantRow } from "@/src/server/repos/combats";
import { insertSessionEvent, nextEventSeq } from "@/src/server/repos/sessions";
import { getCampaign } from "@/src/server/services/campaigns";
import { expireFeatureEffects } from "@/src/server/services/effectExpiry";
import { serverRng } from "@/src/server/services/rng";
import { getOrOpenSessionForCampaign } from "@/src/server/services/sessions";
import { targetSaveBonus } from "@/src/server/services/participantSave";
import { decompterResistancesLegendaires, type EcrireLesUsages } from "@/src/server/services/resistanceLegendaire";

type TypedClient = SupabaseClient<Database>;

/**
 * V3.1-195 (ADR 0098) — le JS répété à la fin du tour du porteur (Magie
 * envoûtante, la plupart des sorts « la cible refait son jet à la fin de
 * chacun de ses tours »). Appelé par la bascule de tour, au MJ seulement :
 * lecture et écriture directes. Le dé est lancé par le serveur (règle 8),
 * chaque jet va au journal, et une réussite retire l'effet par
 * `expireFeatureEffects` (ses états avec lui, jamais en silence).
 */
export async function rollRepeatSavesAtTurnEnd(
  supabase: TypedClient,
  params: {
    campaignId: string;
    combatId: string;
    ending: CombatParticipantRow;
    actorUserId: string;
    /** V4-115 : l'écriture journalisée de la bascule de tour (`patchCombatParticipant`, que ce service ne peut importer) ; absente, le dépôt seul. */
    ecrireUsages?: EcrireLesUsages;
    /** V4-114 : `damage_taken`, les JS refaits parce que le porteur vient de subir des dégâts (Domination) ; absent : fin de tour. */
    quand?: "turn_end" | "damage_taken";
  }
): Promise<{ label: string; roll: number; total: number; dc: number; passed: boolean }[]> {
  const campaign = await getCampaign(supabase, params.campaignId);
  if (!campaign) return [];
  const pcIds = new Set((await listCampaignCharacters(supabase, params.campaignId)).filter((c) => c.is_pc).map((c) => c.entity_id));
  const isPc = params.ending.entity_id !== null && pcIds.has(params.ending.entity_id);
  // Un PJ porte ses effets par son entité ; une autre instance, par `participant:<id>` (ADR 0073).
  const bearer = isPc ? (params.ending.entity_id as string) : `participant:${params.ending.id}`;
  const rows = await listFeatureEffectsForBearers(supabase, {
    campaignId: params.campaignId,
    entityIds: isPc ? [bearer] : [],
    participantIds: isPc ? [] : [params.ending.id],
  });
  const effets = rows.flatMap((row) => {
    const e = effectFromRow(row, bearer);
    return e ? [e] : [];
  });
  const dus = effectsDueForRepeatSave(effets, bearer, params.quand ?? "turn_end");
  if (dus.length === 0) return [];

  const jets: { label: string; roll: number; total: number; dc: number; passed: boolean; legendaire?: true }[] = [];
  const reussis: string[] = [];
  const aggraves: { avant: ActiveDurableEffect; apres: ActiveDurableEffect }[] = [];
  let resistancesEmployees = 0;
  for (const e of dus) {
    const ability = e.repeatSave!.ability;
    const save = await targetSaveBonus(supabase, { target: params.ending, isPc, ability, campaignId: params.campaignId, worldId: campaign.worldId, locale: "fr" });
    const r = rollRepeatSave(e, save, serverRng);
    // V4-115 (F3) : ratée, le monstre emploie une Résistance légendaire qui lui reste (d'office, annulable).
    const legendaire = !r.passed && (save.legendaire ?? 0) > resistancesEmployees;
    if (legendaire) resistancesEmployees += 1;
    jets.push({ label: e.label, ...r, ...(legendaire ? { passed: true, legendaire: true as const } : {}) });
    if (r.passed || legendaire) reussis.push(e.instanceId);
    else {
      const pire = aggraverLEffet(e);
      if (pire) aggraves.push({ avant: e, apres: pire });
    }
  }
  // V4-184 : ratée une seconde fois, l'effet s'aggrave (Souffle de sommeil : Inconscient ; Souffle paralysant : Paralysé).
  if (aggraves.length > 0) {
    let etats = Array.isArray(params.ending.conditions) ? params.ending.conditions.filter((c): c is string => typeof c === "string") : [];
    for (const { avant, apres } of aggraves) {
      const row = effectToRow(apres, avant.ruleKey ?? avant.effectId);
      await updateFeatureEffect(supabase, avant.instanceId, { duration: row.duration as unknown as Json, payload: row.payload as unknown as Json });
      etats = [...etats.filter((c) => !avant.conditions.includes(c)), ...apres.conditions.filter((c) => !etats.includes(c) || avant.conditions.includes(c))];
    }
    await updateCombatParticipant(supabase, params.ending.id, { conditions: etats as unknown as Json });
  }
  if (resistancesEmployees > 0) {
    await decompterResistancesLegendaires(supabase, {
      resolus: jets.filter((j) => j.legendaire).map((j) => ({ action: "saving_throw" as const, who: `participant:${params.ending.id}`, ability: "con", dc: j.dc, roll: j.roll, total: j.total, passed: true, legendary_resistance: true as const })),
      // La bascule de tour (`combats.ts`) donne son écriture journalisée (« ↶ Annuler » rend la Résistance) ; sinon le dépôt seul.
      ecrire: params.ecrireUsages ?? ((id, resourcesUsed) => updateCombatParticipant(supabase, id, { resourcesUsed })),
      peutEcrire: true,
      note: "JS répété",
    });
  }

  const sessionId = await getOrOpenSessionForCampaign(supabase, params.campaignId);
  if (sessionId) {
    const note = jets
      .map((j, i) => `${params.ending.label} refait son JS de ${ABILITY_LABELS[dus[i].repeatSave!.ability]} (${j.label}) : ${j.total} contre DD ${j.dc}, ${j.legendaire ? "raté, puis réussi par sa Résistance légendaire, l'effet prend fin" : j.passed ? "réussi, l'effet prend fin" : aggraves.some((a) => a.avant.instanceId === dus[i]!.instanceId) ? "raté, l'effet s'aggrave" : "raté"}`)
      .join(" ; ");
    await insertSessionEvent(supabase, {
      sessionId,
      seq: await nextEventSeq(supabase, sessionId),
      kind: "rule_application",
      actor: "gm",
      actorUserId: params.actorUserId,
      payload: { note, repeatSaves: jets } as unknown as Json,
    });
  }

  if (reussis.length > 0) {
    await expireFeatureEffects(supabase, {
      campaignId: params.campaignId,
      events: reussis.map((id) => ({ kind: "save_passed" as const, effectInstanceId: id })),
      callerId: params.actorUserId,
      callerIsGm: true,
      // Sans `participants` : relus par le service, à jour.
      combatId: params.combatId,
    });
  }
  return jets;
}
