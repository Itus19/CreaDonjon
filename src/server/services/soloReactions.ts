import "server-only";
import { reactionsDuPj } from "@/src/server/services/reactionsDuPj";
export { reactionsDuPj };
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { annulationParSauvegarde } from "@/src/core/rules/reactionsAuxEvenements";
import { slotLevelsAvailable } from "@/src/core/rules/spellCast";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { getCampaignById, listCampaignCharacters } from "@/src/server/repos/campaigns";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { getCombatById, listCombatParticipants, type CombatParticipantRow } from "@/src/server/repos/combats";
import { getSceneState } from "@/src/server/repos/sceneStates";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { bonusDeFicheAllegee } from "@/src/server/services/npcSpellCasting";
import { depenserReaction } from "@/src/server/services/opportunite";
import { applyRuntimeStateChange, getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { loadSpellActivations } from "@/src/server/services/spellActivations";
import { jetAuPassageDuPj } from "@/src/server/services/jetDuPjEnReaction";
import { applyResolvedEffects } from "@/src/server/services/targetedRoll";
import { jouerTourDesPnj } from "@/src/server/services/soloNpcTurns";
import { getOrOpenSessionForCampaign } from "@/src/server/services/sessions";
import { serverRng } from "@/src/server/services/rng";

type TypedClient = SupabaseClient<Database>;

export type RefusReaction = "not_found" | "forbidden" | "plus_en_attente";

/**
 * V4-109 (esquisse A, choix de l'auteur) — la réponse du personnage à la
 * réaction que la ligne du fil lui offre. Contresort : sa réaction et un
 * emplacement dépensés, le PNJ fait sa sauvegarde de Constitution contre le DD
 * de sorts du personnage (d20 du serveur, règle 8) ; un échec dissipe le sort.
 * Représailles : sa réaction dépensée, une attaque avec l'arme en main contre
 * le PNJ qui l'a frappé. Puis le tour des PNJ reprend. Une autre phrase vaut
 * « laisser » (le tour reprend de lui-même au tour suivant du personnage).
 *
 * Coût : la partie, la scène, le combat et ses lignes, la fiche du personnage ;
 * à la réaction, ses jets enregistrés et ses écritures ; puis la reprise.
 */
export async function repondreReaction(
  supabase: TypedClient,
  params: { campaignId: string; callerId: string; pnjParticipantId: string; reagir: boolean; locale: Locale }
): Promise<{ ok: true; faits: string[] } | { ok: false; reason: RefusReaction }> {
  const campagne = await getCampaignById(supabase, params.campaignId);
  if (!campagne) return { ok: false, reason: "not_found" };
  if (campagne.mode !== "solo" || campagne.gm_user_id !== params.callerId) return { ok: false, reason: "forbidden" };
  const scene = await getSceneState(supabase, params.campaignId);
  const pause = scene?.npcEnPause;
  const offre = pause?.reactionPj;
  if (!scene?.activeCombatId || !pause || !offre || pause.pnjParticipantId !== params.pnjParticipantId) return { ok: false, reason: "plus_en_attente" };
  const [combat, lignes, persos] = await Promise.all([getCombatById(supabase, pause.combatId), listCombatParticipants(supabase, pause.combatId), listCampaignCharacters(supabase, params.campaignId)]);
  const pcs = new Set(persos.filter((c) => c.is_pc).map((c) => c.entity_id));
  const pj = lignes.find((l) => l.entity_id !== null && pcs.has(l.entity_id));
  const pnj = lignes.find((l) => l.id === params.pnjParticipantId);
  if (!combat || !pj?.entity_id || !pnj) return { ok: false, reason: "plus_en_attente" };

  let faits: string[] = [];
  let annule = false;
  if (!params.reagir) {
    faits = [offre.kind === "contresort" ? `${pj.label} laisse ${pnj.label} lancer son sort.` : `${pj.label} ne rend pas le coup.`];
  } else {
    const ctx = await resolveCharacterActionContext(supabase, pj.entity_id, params.campaignId, params.locale);
    if (!ctx) return { ok: false, reason: "plus_en_attente" };
    await depenserReaction(supabase, pj, combat, params.callerId);
    if (offre.kind === "contresort") {
      const r = await contrer(supabase, { ctx, campaignId: params.campaignId, callerId: params.callerId, regle: offre.regle, label: offre.label, pnj, sortNom: offre.sort?.nom ?? "son sort" });
      faits = r.faits;
      annule = r.annule;
    } else {
      const coup = await jetAuPassageDuPj(supabase, { campaignId: params.campaignId, locale: params.locale, entityId: pj.entity_id, label: pj.label, cible: { label: pnj.label, ac: pnj.ac } });
      faits = [`${offre.label} : ${coup.phrase}`];
      if (coup.degats > 0) {
        const { changes } = await applyResolvedEffects(supabase, {
          campaignId: params.campaignId,
          callerId: params.callerId,
          actor: null,
          scene,
          spend: null,
          effects: [{ action: "deal_damage", who: `participant:${pnj.id}`, amount: coup.degats }],
          note: offre.label,
          fromEventId: null,
          combatId: combat.id,
          participants: lignes,
        });
        faits.push(...changes);
      }
    }
  }
  const suite = await jouerTourDesPnj(supabase, {
    campaignId: params.campaignId,
    callerId: params.callerId,
    pcEntityId: pj.entity_id,
    locale: params.locale,
    reprise: { pnjParticipantId: pnj.id, touche: false, bonusCaPj: 0, reaction: { reagi: params.reagir, annule, faits } },
  });
  return { ok: true, faits: suite };
}

/** Contresort du personnage : l'emplacement le plus bas libre, puis la sauvegarde du PNJ contre son DD de sorts. */
async function contrer(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; campaignId: string; callerId: string; regle: string; label: string; pnj: CombatParticipantRow; sortNom: string }
): Promise<{ annule: boolean; faits: string[] }> {
  const etat = await getEntityRuntimeState(supabase, p.ctx.entityId, p.campaignId);
  const sorts = await loadSpellActivations(supabase, p.ctx);
  const activation = sorts[p.regle]?.activations.find((a) => a.trigger?.on === "event");
  const op = activation?.event_operations?.find((o) => o.op === "cancel");
  const niveau = activation?.cost.slot?.level ?? 3;
  const [emplacement] = slotLevelsAvailable({ spellLevel: niveau, slots: p.ctx.sheet.spellcasting?.slots ?? {}, used: etat.spell_slots_used, pact: p.ctx.sheet.spellcasting?.pactSlots ?? null, pactUsed: etat.pact_slots_used });
  if (!activation || !op || op.op !== "cancel" || !emplacement) return { annule: false, faits: [`${p.ctx.entityName} ne peut plus lancer ${p.label} (plus d'emplacement).`] };
  await applyRuntimeStateChange(supabase, {
    entityId: p.ctx.entityId,
    campaignId: p.campaignId,
    patch:
      emplacement.pool === "pact"
        ? { pact_slots_used: etat.pact_slots_used + 1 }
        : { spell_slots_used: { ...etat.spell_slots_used, [String(emplacement.level)]: (etat.spell_slots_used[String(emplacement.level)] ?? 0) + 1 } },
    note: `${p.label} : emplacement de niveau ${emplacement.level}`,
    sessionId: await getOrOpenSessionForCampaign(supabase, p.campaignId),
    actor: "player",
    actorUserId: p.callerId,
  });
  const dd = p.ctx.sheet.spellcasting?.saveDc ?? 10;
  let bonus = 0;
  if (p.pnj.entity_id) {
    const [bloc] = await listBlocksByTypeForEntities(supabase, [p.pnj.entity_id], "statblock");
    const fiche = bloc ? zStatblockBlockData.safeParse(bloc.data) : null;
    if (fiche?.success) bonus = bonusDeFicheAllegee(fiche.data)(op.save?.ability ?? "con");
  }
  const d20 = serverRng.nextInt(20) + 1;
  const issue = annulationParSauvegarde(op, { dc: dd, d20, bonus });
  const jet = issue.jet ? ` : sauvegarde de Constitution de ${p.pnj.label} ${issue.jet.total} (dé : ${d20}) contre DD ${dd}, ${issue.annule ? "échec" : "réussite"}` : "";
  return {
    annule: issue.annule,
    faits: [`${p.ctx.entityName} lance ${p.label} (emplacement de niveau ${emplacement.level})${jet}. ${issue.annule ? `${p.sortNom} se dissipe sans effet.` : `${p.sortNom} passe.`}`],
  };
}
