import "server-only";
import { zObstacles, type Obstacle } from "@/src/core/rules/obstaclesDuCombat";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { aggraverLEffet, apresLeJetRepete, retenueDuJetRate, effectFromRow, effectToRow, effectsDueForRepeatSave, rollRepeatSave, type ActiveDurableEffect } from "@/src/core/rules/durableEffects";
import { ABILITY_LABELS } from "@/src/core/rules/abilities";
import { insertFeatureEffect, listFeatureEffectsForBearers, updateFeatureEffect } from "@/src/server/repos/activeEffects";
import { listCampaignCharacters } from "@/src/server/repos/campaigns";
import { listCombatParticipants, updateCombatParticipant, type CombatParticipantRow } from "@/src/server/repos/combats";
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
    /** V4-192 : `turn_start`, au début du tour du porteur, après l'effet de chaque tour (Châtiment de fournaise). */
    quand?: "turn_end" | "damage_taken" | "source_turn_start" | "turn_start";
    /** V4-181 : pour `source_turn_start`, la clé de la créature dont le tour commence (la source des effets). */
    source?: string;
    /**
     * V4-195 (Malédiction) : qui date la fin du tour en cours, pour la retenue d'un JS raté (`holdOnFail`) : la table
     * date par la ligne (`participant:<id>`, même pour un PJ), le solo par la clé du porteur. Absent : la clé du porteur.
     */
    acteurDuTour?: string;
  }
): Promise<{ label: string; roll: number; total: number; dc: number; passed: boolean; suite?: string; retenu?: true }[]> {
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
  const dus =
    params.quand === "source_turn_start"
      ? effectsDueForRepeatSave(effets, params.source ?? "", "source_turn_start").filter((e) => e.bearer === bearer)
      : await sansLesSourcesEnVue(supabase, effectsDueForRepeatSave(effets, bearer, params.quand ?? "turn_end"), { campaignId: params.campaignId, combatId: params.combatId, worldId: campaign.worldId, porteur: params.ending, pcIds });
  if (dus.length === 0) return [];

  const jets: { label: string; roll: number; total: number; dc: number; passed: boolean; legendaire?: true; suite?: string; retenu?: true }[] = [];
  const reussis: string[] = [];
  const aggraves: { avant: ActiveDurableEffect; apres: ActiveDurableEffect }[] = [];
  let resistancesEmployees = 0;
  for (const e of dus) {
    const ability = e.repeatSave!.ability;
    const save = await targetSaveBonus(supabase, { target: params.ending, isPc, ability, campaignId: params.campaignId, worldId: campaign.worldId, locale: "fr" });
    // V4-195 (Fou rire) : refait aux dégâts avec l'Avantage quand la fiche le dit.
    const r = rollRepeatSave(e, save, serverRng, { avantage: params.quand === "damage_taken" && e.repeatSave?.alsoOnDamage?.advantage === true });
    // V4-115 (F3) : ratée, le monstre emploie une Résistance légendaire qui lui reste (d'office, annulable).
    const legendaire = !r.passed && (save.legendaire ?? 0) > resistancesEmployees;
    if (legendaire) resistancesEmployees += 1;
    // V4-181 : un compte (couche indigo) ou une issue en échec (couche violette).
    const issue = await issueDuJet(supabase, { e, passed: r.passed || legendaire, ligne: params.ending, campaignId: params.campaignId, isPc, acteurDuTour: params.acteurDuTour ?? bearer });
    jets.push({ label: e.label, ...r, ...(legendaire ? { passed: true, legendaire: true as const } : {}), ...(issue.suite ? { suite: issue.suite } : {}), ...(issue.retenu ? { retenu: true as const } : {}) });
    if (issue.finit) reussis.push(e.instanceId);
    else if (!r.passed && !legendaire && !e.repeatSave!.holdOnFail) {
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
      .map((j, i) => `${params.ending.label} refait son JS de ${ABILITY_LABELS[dus[i].repeatSave!.ability]} (${j.label}) : ${j.total} contre DD ${j.dc}, ${j.suite ?? (j.legendaire ? "raté, puis réussi par sa Résistance légendaire, l'effet prend fin" : j.passed ? "réussi, l'effet prend fin" : aggraves.some((a) => a.avant.instanceId === dus[i]!.instanceId) ? "raté, l'effet s'aggrave" : "raté")}`)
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

/**
 * V4-195 (Terreur) — un JS refait « d'où elle ne vous a plus dans son champ de vision » : gardé seulement quand le
 * porteur ne voit pas sa source (vue du moteur : lumière, sens, états, zones de vue ; les murs d'un plan de table ne
 * sont pas lus, le MJ tranche). Une source absente du combat ne se voit pas. Coût (QUOTAS) : rien sans un tel effet ;
 * sinon le combat, ses lignes et la vue (fiche ou bloc de stats des deux).
 */
async function sansLesSourcesEnVue(
  supabase: TypedClient,
  dus: ActiveDurableEffect[],
  p: { campaignId: string; combatId: string; worldId: string; porteur: CombatParticipantRow; pcIds: ReadonlySet<string> },
): Promise<ActiveDurableEffect[]> {
  if (!dus.some((e) => e.repeatSave?.siLaSourceNeSeVoitPas)) return dus;
  const [{ getCombatById }, { attackSightFor }] = await Promise.all([import("@/src/server/repos/combats"), import("@/src/server/services/combatPerception")]);
  const [combat, lignes] = await Promise.all([getCombatById(supabase, p.combatId), listCombatParticipants(supabase, p.combatId)]);
  const garde: ActiveDurableEffect[] = [];
  let obstacles: Obstacle[] | undefined;
  for (const e of dus) {
    if (!e.repeatSave?.siLaSourceNeSeVoitPas) {
      garde.push(e);
      continue;
    }
    const source = lignes.find((l) => (e.source.startsWith("participant:") ? l.id === e.source.slice("participant:".length) : l.entity_id === e.source));
    if (!combat || !source) {
      garde.push(e);
      continue;
    }
    const vue = await attackSightFor(supabase, { combat, rows: lignes, attacker: p.porteur, target: source, campaignId: p.campaignId, worldId: p.worldId, locale: "fr", pcEntityIds: p.pcIds });
    if (vue.attackerSees === "unseen") {
      garde.push(e);
      continue;
    }
    // V4-195 (Terreur, à la table) : un mur peint sur le plan (abri total) entre elle et la source la cache aussi.
    const porteurPose = lignes.find((l) => l.id === p.porteur.id) ?? p.porteur;
    if (porteurPose.pos_x !== null && source.pos_x !== null) {
      // Les cases peintes viennent du combat déjà lu : aucune lecture de plus.
      const { abriDuPlan } = await import("@/src/server/services/obstaclesDuCombat");
      if (obstacles === undefined) {
        const lu = zObstacles.safeParse(combat.obstacles ?? []);
        if (!lu.success) console.error("Obstacles du combat illisibles : la Terreur se lit sans mur", p.combatId, lu.error.issues[0]?.message);
        obstacles = lu.success ? lu.data : [];
      }
      if (abriDuPlan(obstacles, lignes, porteurPose, source)?.bonus === null) garde.push(e);
    }
  }
  return garde;
}

/**
 * V4-181 — l'issue d'un JS répété : sans compte, une réussite finit l'effet (comme avant). Avec un compte (couche
 * indigo du Mur prismatique), le compte s'écrit dans l'effet ; au bout, l'effet finit, les échecs posent leurs états
 * (Pétrifié) et, avec `leaves_plan`, la créature quitte le plan (couche violette : exilée sur un autre plan).
 */
async function issueDuJet(
  supabase: TypedClient,
  p: { e: ActiveDurableEffect; passed: boolean; ligne: CombatParticipantRow; campaignId: string; isPc: boolean; acteurDuTour: string },
): Promise<{ finit: boolean; suite?: string; retenu?: true }> {
  const rs = p.e.repeatSave!;
  // V4-195 (Malédiction) : le JS ne finit rien ; raté, la retenue (l'action perdue) tient jusqu'à la fin du tour en cours.
  if (rs.holdOnFail) {
    if (p.passed) return { finit: false, suite: "réussi, il agit normalement ce tour" };
    const retenue = retenueDuJetRate(p.e, p.acteurDuTour)!;
    const row = effectToRow(retenue, p.e.ruleKey ?? p.e.effectId);
    await insertFeatureEffect(supabase, {
      campaignId: p.campaignId,
      bearer: p.isPc && p.ligne.entity_id ? { entityId: p.ligne.entity_id } : { participantId: p.ligne.id },
      label: row.label,
      sourceKey: row.source_key,
      modifiers: row.modifiers as unknown as Json,
      duration: row.duration as unknown as Json,
      payload: row.payload as unknown as Json,
    });
    return { finit: false, suite: "raté, il perd son action ce tour", retenu: true };
  }
  const apres = apresLeJetRepete(rs, p.passed);
  if (!rs.tally) return { finit: apres.fin === "passed" };
  if (apres.fin === null) {
    const row = effectToRow({ ...p.e, repeatSave: apres.repeatSave }, p.e.effectId);
    await updateFeatureEffect(supabase, p.e.instanceId, { payload: row.payload as unknown as Json });
    const t = apres.repeatSave.tally!;
    return { finit: false, suite: `${p.passed ? "réussi" : "raté"} (${t.passed} réussite${t.passed > 1 ? "s" : ""}, ${t.failed} échec${t.failed > 1 ? "s" : ""} sur ${t.needed})` };
  }
  if (apres.fin === "passed") return { finit: true, suite: "réussi, l'effet prend fin" };
  const etats = Array.isArray(p.ligne.conditions) ? p.ligne.conditions.filter((c): c is string => typeof c === "string") : [];
  const poser = apres.poser.filter((c) => !etats.includes(c));
  if (poser.length > 0 || apres.quitteLePlan) {
    await updateCombatParticipant(supabase, p.ligne.id, { ...(poser.length > 0 ? { conditions: [...etats, ...poser] as unknown as Json } : {}), ...(apres.quitteLePlan ? { position: null } : {}) });
  }
  const suites = [
    "raté, l'effet prend fin",
    ...(poser.length > 0 ? [`${p.ligne.label} est désormais ${poser.join(", ")}`] : []),
    ...(apres.quitteLePlan ? [`${p.ligne.label} est emporté·e sur un autre plan d'existence (au choix du MJ) et quitte le plan`] : []),
  ];
  return { finit: true, suite: suites.join(" ; ") };
}

/**
 * V4-181 — au début du tour d'une créature, les JS répétés des effets qu'ELLE a posés sur d'autres (la couche
 * violette du Mur prismatique : « au début de votre tour suivant »). Lu seulement si la créature a un objet de sort
 * sur le plan (le mur) ; sinon rien, aucune lecture. Les porteurs refont chacun leur JS, comme à la fin de leur tour.
 */
export async function rollRepeatSavesAtSourceTurnStart(
  supabase: TypedClient,
  params: { campaignId: string; combatId: string; starting: CombatParticipantRow; participants: readonly CombatParticipantRow[]; actorUserId: string },
): Promise<number> {
  const aUnObjet = params.participants.some((l) => l.summoned_by === params.starting.id && l.rule_key !== null && l.rule_key === l.source_rule_key);
  if (!aUnObjet) return 0;
  const pcIds = new Set((await listCampaignCharacters(supabase, params.campaignId)).filter((c) => c.is_pc).map((c) => c.entity_id));
  const cleDe = (l: CombatParticipantRow) => (l.entity_id && pcIds.has(l.entity_id) ? l.entity_id : `participant:${l.id}`);
  const source = cleDe(params.starting);
  const autres = params.participants.filter((l) => l.id !== params.starting.id);
  const rows = await listFeatureEffectsForBearers(supabase, {
    campaignId: params.campaignId,
    entityIds: autres.flatMap((l) => (l.entity_id && pcIds.has(l.entity_id) ? [l.entity_id] : [])),
    participantIds: autres.filter((l) => !(l.entity_id && pcIds.has(l.entity_id))).map((l) => l.id),
  });
  let n = 0;
  for (const l of autres) {
    const bearer = cleDe(l);
    const effets = rows.flatMap((row) => {
      const sienne = bearer.startsWith("participant:") ? row.combat_participant_id === l.id : row.entity_id === l.entity_id;
      const e = sienne ? effectFromRow(row, bearer) : null;
      return e ? [e] : [];
    });
    if (effectsDueForRepeatSave(effets, source, "source_turn_start").length === 0) continue;
    const ligne = (await listCombatParticipants(supabase, params.combatId)).find((x) => x.id === l.id) ?? l;
    await rollRepeatSavesAtTurnEnd(supabase, { campaignId: params.campaignId, combatId: params.combatId, ending: ligne, actorUserId: params.actorUserId, quand: "source_turn_start", source });
    n += 1;
  }
  return n;
}

/**
 * V4-195 (Fou rire, Domination) — les JS refaits aux dégâts quand une personne qui joue écrit elle-même les dégâts à
 * la table : effets lus et retirés par la voie signée (ADR 0041), dé du serveur. Seule l'issue simple est jouée (une
 * réussite finit l'effet) ; un compte, une aggravation ou une Résistance légendaire restent au MJ (le fait le dit).
 * Rend les phrases du jet, que l'appelant met au journal du geste. Coût (QUOTAS) : une lecture signée des effets du
 * combat ; par effet dû, la sauvegarde de la cible (sa fiche ou son bloc de stats) ; un retrait signé par réussite.
 */
export async function jetsRepetesAuxDegatsSignes(
  supabase: TypedClient,
  params: { campaignId: string; combatId: string; lignes: readonly CombatParticipantRow[]; pcEntityIds: ReadonlySet<string>; callerId: string },
): Promise<string[]> {
  const campaign = await getCampaign(supabase, params.campaignId);
  if (!campaign || params.lignes.length === 0) return [];
  const { readCombatEffectsForEngine } = await import("@/src/server/services/engineSigning");
  const rows = await readCombatEffectsForEngine(supabase, { campaignId: params.campaignId, combatId: params.combatId });
  const faits: string[] = [];
  const reussis: string[] = [];
  for (const ligne of params.lignes) {
    const isPc = ligne.entity_id !== null && params.pcEntityIds.has(ligne.entity_id);
    const bearer = isPc ? (ligne.entity_id as string) : `participant:${ligne.id}`;
    const effets = rows.flatMap((row) => {
      const aLui = isPc ? row.entity_id === ligne.entity_id : row.combat_participant_id === ligne.id;
      const e = aLui ? effectFromRow(row, bearer) : null;
      return e ? [e] : [];
    });
    for (const e of effectsDueForRepeatSave(effets, bearer, "damage_taken")) {
      const ability = e.repeatSave!.ability;
      if (e.repeatSave!.tally || e.repeatSave!.escalate) {
        faits.push(`${ligne.label} refait son JS de ${ABILITY_LABELS[ability]} (${e.label}) : le MJ le lance.`);
        continue;
      }
      const save = await targetSaveBonus(supabase, { target: ligne, isPc, ability, campaignId: params.campaignId, worldId: campaign.worldId, locale: "fr" });
      const r = rollRepeatSave(e, save, serverRng, { avantage: e.repeatSave?.alsoOnDamage?.advantage === true });
      faits.push(`${ligne.label} refait son JS de ${ABILITY_LABELS[ability]} (${e.label}) : ${r.passed ? "réussi, l'effet prend fin" : "raté"}.`);
      if (r.passed) reussis.push(e.instanceId);
    }
  }
  if (reussis.length > 0) {
    await expireFeatureEffects(supabase, {
      campaignId: params.campaignId,
      events: reussis.map((id) => ({ kind: "save_passed" as const, effectInstanceId: id })),
      callerId: params.callerId,
      callerIsGm: false,
      combatId: params.combatId,
    });
  }
  return faits;
}
