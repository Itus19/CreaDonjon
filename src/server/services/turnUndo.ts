import "server-only";
import { defaireFacade } from "@/src/server/services/attitudeFacade";
import { defaireRessenti, estUnRessenti } from "@/src/server/services/ressentiDuGeste";
import { deletePcDeedsBySourceEvents } from "@/src/server/repos/pcDeeds";
import { deletePcTitlesBySourceEvents } from "@/src/server/repos/pcTitles";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { lastUndoableTurn, type JournalEvent } from "@/src/core/rules/turnUndo";
import { zRuntimeState } from "@/src/core/schemas/runtimeState";
import { zSceneState } from "@/src/core/rules/scene";
import { getCampaignById, getClaimedCharacterEntityId } from "@/src/server/repos/campaigns";
import { joueCeSolo } from "@/src/server/services/quiJoue";
import { parseTableSettings } from "@/src/core/campaigns/tableSettings";
import { getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { getOpenSessionForCampaign, insertSessionEvent, nextEventSeq } from "@/src/server/repos/sessions";
import { finDuJournal, versJournal } from "@/src/server/services/finDuJournal";
import { listAiProposalsBySessionEventIds, updateAiProposalStatus } from "@/src/server/repos/aiProposals";
import { softDeleteEntity } from "@/src/server/repos/entities";
import { deleteDiscoveriesBySourceEvents } from "@/src/server/repos/entityDiscoveries";
import { deleteFacetDiscoveriesBySourceEvents } from "@/src/server/repos/entityFacetDiscoveries";
import { deleteNpcKnowledgeByFacets, deleteNpcKnowledgeBySourceEvents } from "@/src/server/repos/npcKnowledge";
import { facetteDeRumeur } from "@/src/core/reputation/rumeur";
import { deleteAgendaByProposal } from "@/src/server/repos/lifeAgenda";
import { restorePcConcealments } from "@/src/server/services/pcConcealment";
import { deleteFeatureEffectsCreatedSince, deleteParticipantFeatureEffectsCreatedSince, insertFeatureEffect } from "@/src/server/repos/activeEffects";
import { deleteRuntimeState, putRuntimeState } from "@/src/server/repos/runtimeState";
import { putSceneState } from "@/src/server/repos/sceneStates";
import { zInventoryBlockData } from "@/src/core/schemas/blocks/inventory";
import { restoreInventory } from "@/src/server/services/inventoryActions";
import { removeAppliedNote } from "@/src/server/services/aiProposals";
import { deleteCombatById } from "@/src/server/services/combats";
import { listCombatParticipants, updateCombat, updateCombatParticipant } from "@/src/server/repos/combats";
import { restaurerQuetes } from "@/src/server/services/soloQuests";
import { defaireEffetsDIntrigue, restaurerIntrigues } from "@/src/server/services/intrigues";

type TypedClient = SupabaseClient<Database>;

/** Une ligne de combat relevée avant le tour, telle qu'elle revient (annulation d'un tour, round repris de V5-41). */
export function patchDeLaLigne(b: Record<string, unknown>): Parameters<typeof updateCombatParticipant>[2] {
  return {
    ...(typeof b.hp_current === "number" || b.hp_current === null ? { hpCurrent: b.hp_current as number | null } : {}),
    ...(typeof b.temp_hp === "number" ? { tempHp: b.temp_hp } : {}),
    ...(Array.isArray(b.conditions) ? { conditions: b.conditions as Json } : {}),
    ...("concentration" in b ? { concentration: (b.concentration ?? null) as Json } : {}),
    ...("resources_used" in b ? { resourcesUsed: b.resources_used as Json } : {}),
    // V4-65 : une réaction de PNJ dépensée pendant le tour (attaque d'opportunité, Parade) est rendue.
    ...("turn_usage" in b ? { turnUsage: b.turn_usage as Json } : {}),
  };
}

/** Les places du plan au début du tour : seules les lignes qui ont bougé s'écrivent. */
export async function remettreLesPlaces(supabase: TypedClient, combatId: string, places: Readonly<Record<string, { x: number; y: number } | null>>): Promise<void> {
  for (const l of await listCombatParticipants(supabase, combatId)) {
    const p = places[l.id];
    if (p === undefined || ((p?.x ?? null) === l.pos_x && (p?.y ?? null) === l.pos_y)) continue;
    await updateCombatParticipant(supabase, l.id, { position: p });
  }
}

export type UndoTurnResult =
  | {
      ok: true;
      /** Les événements du tour défait (le fil les cache désormais). */
      undoneEventIds: string[];
      reverted: { entities: number; proposals: number; discoveries: number; facets: number; knowledge: number; deeds: number; marks: number; effects: number; state: boolean; scene: boolean; inventory: boolean; quests: number; intrigues: number; participants: number };
    }
  | { ok: false; reason: "not_found" | "not_solo" | "forbidden" | "nothing_to_undo" | "permadeath" };

/**
 * V3-F2 (PDD §29 « Annulation ») — annuler le dernier tour d'une partie solo.
 * Le journal reste en ajout seul : un événement `system` (`undo_turn`) nomme
 * les événements défaits, jamais une suppression. Ce que le tour avait écrit
 * est retiré ou restauré :
 * - les fiches nées automatiquement (`auto_applied`) passent à la corbeille
 *   (suppression douce), leur proposition à `reverted` ; une note du monde
 *   ajoutée d'office (V3.2-27) quitte le wiki ; une proposition en
 *   attente aussi. Une proposition acceptée à la main reste : c'était un choix ;
 * - les découvertes posées par le tour sont retirées, avec les indices
 *   (facettes) révélés et ce que les PNJ ont appris du personnage (V3.2-83) ;
 *   un paragraphe de description caché ou révélé revient comme il était ;
 * - l'état de jeu du personnage et la scène reviennent à ceux relevés au début
 *   du tour (`undo_before`), et les effets posés depuis sont retirés ;
 * - l'inventaire revient à celui du début du tour (V3.2-8 : un échange l'a
 *   peut-être modifié), s'il a été relevé ;
 * - les quêtes et les intrigues que le tour a changées (V3.2-94, V3.2-112)
 *   reviennent à leur relevé ;
 * - les lignes de combat que le tour a changées (V3.2-119 : dégâts, états
 *   d'un sort) reviennent à leur relevé `before`, et les effets posés sur
 *   elles depuis le début du tour sont retirés ;
 * - les quêtes que le tour a changées (V3.2-94 : une offre acceptée) reviennent
 *   à leur bloc d'avant ; la page d'une quête inventée part à la corbeille
 *   comme toute fiche née d'office.
 * Un second appel remonte d'un tour.
 *
 * Droit : le MJ de la campagne solo (la joueuse elle-même), vérifié ici.
 * Coût (QUOTAS) : la campagne, la séance et la fin de son journal (V4-374), les propositions du
 * tour ; une écriture par chose défaite (deux suppressions de plus depuis
 * V3.2-83, indices et savoir des PNJ) ; un événement de journal.
 */
export async function undoLastSoloTurn(supabase: TypedClient, params: { campaignId: string; callerId: string }): Promise<UndoTurnResult> {
  const campaign = await getCampaignById(supabase, params.campaignId);
  if (!campaign) return { ok: false, reason: "not_found" };
  if (campaign.mode !== "solo") return { ok: false, reason: "not_solo" };
  if (!(await joueCeSolo(supabase, campaign, params.callerId))) return { ok: false, reason: "forbidden" };
  // V3.2-91 : la mort définitive ne se défait pas. Deux lectures, seulement quand le réglage est allumé.
  if (parseTableSettings(campaign.table_settings).solo_permadeath) {
    const pj = await getClaimedCharacterEntityId(supabase, { campaignId: params.campaignId, userId: params.callerId });
    if (pj && (await getEntityRuntimeState(supabase, pj, params.campaignId)).death_saves.fail >= 3) return { ok: false, reason: "permadeath" };
  }
  const session = await getOpenSessionForCampaign(supabase, params.campaignId);
  if (!session) return { ok: false, reason: "nothing_to_undo" };

  const lignes = await finDuJournal(supabase, session.id, (j) => lastUndoableTurn(j) !== null);
  const journal: JournalEvent[] = lignes.map(versJournal);
  const tour = lastUndoableTurn(journal);
  if (!tour) return { ok: false, reason: "nothing_to_undo" };
  const debut = lignes.find((l) => l.id === tour.startId)!.created_at;

  // 1. Les propositions nées du tour.
  let entities = 0;
  let proposals = 0;
  for (const p of await listAiProposalsBySessionEventIds(supabase, tour.eventIds)) {
    if (p.status === "applied" && p.autoApplied) {
      // V3.2-27 : une note du monde ajoutée d'office quitte le wiki avec son tour.
      if (p.kind === "update_block") {
        const retrait = await removeAppliedNote(supabase, { proposalId: p.id, userId: params.callerId });
        if (retrait.ok) proposals += 1;
        else console.error("Note du monde du tour non retirée", p.id, retrait.reason);
        continue;
      }
      // V3.2-32 : un rendez-vous inscrit par le tour quitte l'agenda (la scène revient d'elle-même, plus bas).
      if (p.kind === "set_agenda") await deleteAgendaByProposal(supabase, { campaignId: params.campaignId, proposalId: p.id });
      // V3.2-15 : une façade posée par le tour : celle d'avant revient (un souvenir de plus, le journal est en ajout seul).
      // V3.2-157 : un ressenti né d'un geste vu : un souvenir compensatoire retire l'écart du tour.
      if (p.kind === "set_attitude" && estUnRessenti(p)) {
        if (!(await defaireRessenti(supabase, p))) console.error("Ressenti du tour non défait", p.id);
      } else if (p.kind === "set_attitude" && !(await defaireFacade(supabase, p))) console.error("Façade du tour non défaite", p.id);
      if (p.kind === "create_entity" && p.targetEntityId) {
        if ((await softDeleteEntity(supabase, p.targetEntityId)).deleted) entities += 1;
      }
      await updateAiProposalStatus(supabase, { id: p.id, status: "reverted", reviewedBy: params.callerId, appliedAt: p.appliedAt });
      proposals += 1;
    } else if (p.status === "pending") {
      await updateAiProposalStatus(supabase, { id: p.id, status: "reverted", reviewedBy: params.callerId });
      proposals += 1;
    }
  }

  // 2. Les découvertes du tour.
  const discoveries = await deleteDiscoveriesBySourceEvents(supabase, { campaignId: params.campaignId, eventIds: tour.eventIds });
  // V3.2-83 : les indices révélés et ce que les PNJ ont appris, nés des événements du tour ; un signe caché revient.
  // V3.2-166 : et les hauts faits du tour (leurs témoins l'oublient par la ligne d'avant).
  const [facets, savoirsDuTour, deedIds] = await Promise.all([
    deleteFacetDiscoveriesBySourceEvents(supabase, { campaignId: params.campaignId, eventIds: tour.eventIds }),
    deleteNpcKnowledgeBySourceEvents(supabase, { campaignId: params.campaignId, eventIds: tour.eventIds }),
    deletePcDeedsBySourceEvents(supabase, { campaignId: params.campaignId, eventIds: tour.eventIds }),
  ]);
  // V3.2-167 : la rumeur d'un haut fait effacé s'oublie aussi.
  const knowledge = savoirsDuTour + (await deleteNpcKnowledgeByFacets(supabase, { campaignId: params.campaignId, facets: deedIds.map(facetteDeRumeur) }));
  // V3.2-170 : un surnom donné pendant le tour s'efface (celui d'un haut fait effacé part avec lui, en cascade).
  await deletePcTitlesBySourceEvents(supabase, { campaignId: params.campaignId, eventIds: tour.eventIds });
  const deeds = deedIds.length;
  const marks = await restorePcConcealments(supabase, {
    payloads: lignes.filter((l) => tour.eventIds.includes(l.id) && l.kind === "rule_application").map((l) => l.payload),
    callerId: params.callerId,
  });

  // 2 bis. V3.2-119 : les lignes de combat que le tour a changées (dégâts, états d'un sort) reviennent comme avant,
  //   et les effets posés sur elles depuis le début du tour s'en vont. Avant l'état du personnage : sa fiche,
  //   restaurée ensuite, a le dernier mot sur sa propre ligne. Un combat ouvert par le tour part plus bas, entier.
  const combatsDuTour = new Set(
    lignes
      .filter((l) => tour.eventIds.includes(l.id))
      .map((l) => (l.payload as Record<string, unknown> | null)?.combat_opened_id)
      .filter((id): id is string => typeof id === "string")
  );
  let participants = 0;
  for (const ligne of tour.participantsBefore ?? []) {
    if (combatsDuTour.has(ligne.combatId)) continue;
    await updateCombatParticipant(supabase, ligne.participantId, patchDeLaLigne(ligne.before));
    participants += 1;
  }

  // 3. L'état d'avant le tour (absent d'un tour journalisé avant V3-F2 : rien n'est restauré).
  let effects = 0;
  let state = false;
  let scene = false;
  let inventory = false;
  if (tour.before) {
    effects = await deleteFeatureEffectsCreatedSince(supabase, { entityId: tour.before.entity_id, campaignId: params.campaignId, since: debut });
    effects += await deleteParticipantFeatureEffectsCreatedSince(supabase, { campaignId: params.campaignId, since: debut });
    if (tour.before.runtime === null) {
      // Pas encore d'état en base au début du tour : la ligne écrite depuis s'en va, l'état par défaut revient.
      await deleteRuntimeState(supabase, { entityId: tour.before.entity_id, campaignId: params.campaignId });
      state = true;
    } else {
      const runtime = zRuntimeState.safeParse(tour.before.runtime);
      if (runtime.success) {
        // V3.2-68 : une demande liée au combat que ce tour retire (l'initiative, l'attaque qui l'ouvrait) tombe avec lui.
        const ouvert = runtime.data.pending_request?.combat_opened_id;
        const etat = ouvert && combatsDuTour.has(ouvert) ? { ...runtime.data, pending_request: null } : runtime.data;
        await putRuntimeState(supabase, { entityId: tour.before.entity_id, campaignId: params.campaignId, state: etat as unknown as Json });
        state = true;
      }
    }
    // V4-64 (ADR 0151) : le compte du tour du personnage en combat revient à celui d'avant son premier geste
    // (sauf si le combat part avec le tour) ; sinon, annuler au milieu d'un tour laisserait l'action dépensée.
    const usage = tour.before.turn_usage;
    if (usage && !combatsDuTour.has(usage.combat_id)) {
      await updateCombatParticipant(supabase, usage.participant_id, { turnUsage: (usage.turn_usage ?? {}) as Json });
      // Le round aussi : le compte du tour se date de lui, et un round repris l'avait fait reculer (V5-41).
      if (usage.round !== undefined) await updateCombat(supabase, usage.combat_id, { round: usage.round });
    }
    if (usage && tour.before.places && !combatsDuTour.has(usage.combat_id)) await remettreLesPlaces(supabase, usage.combat_id, tour.before.places);
    // V5-41 : ce qu'un round repris avait retiré revient avec lui.
    for (const e of tour.effetsRetires ?? []) {
      const porteur = typeof e.entity_id === "string" ? { entityId: e.entity_id } : typeof e.combat_participant_id === "string" ? { participantId: e.combat_participant_id } : null;
      if (porteur) await insertFeatureEffect(supabase, { campaignId: params.campaignId, bearer: porteur, label: String(e.label ?? ""), sourceKey: String(e.source_key ?? ""), modifiers: (e.modifiers ?? []) as Json, duration: (e.duration ?? {}) as Json, payload: (e.payload ?? {}) as Json });
    }
    const sceneAvant = zSceneState.safeParse(tour.before.scene);
    if (sceneAvant.success) {
      await putSceneState(supabase, { campaignId: params.campaignId, state: sceneAvant.data, updatedBy: params.callerId });
      scene = true;
    }
    if (tour.before.inventory !== undefined) {
      const avant = tour.before.inventory === null ? null : zInventoryBlockData.safeParse(tour.before.inventory);
      if (avant === null || avant.success) {
        inventory = await restoreInventory(supabase, { entityId: tour.before.entity_id, before: avant === null ? null : avant.data, actorUserId: params.callerId });
      } else {
        console.error("Inventaire relevé illisible, non restauré", tour.before.entity_id, avant.error.issues);
      }
    }
  }

  // 3 ter. ADR 0123 : les sacs d'autres fiches que le tour a remplis (le butin d'un voleur) reviennent comme avant.
  for (const autre of tour.othersInventoryBefore ?? []) {
    const avant = autre.inventory === null ? null : zInventoryBlockData.safeParse(autre.inventory);
    if (avant !== null && !avant.success) {
      console.error("Inventaire relevé d'une autre fiche illisible, non restauré", autre.entity_id, avant.error.issues);
      continue;
    }
    if (await restoreInventory(supabase, { entityId: autre.entity_id, before: avant === null ? null : avant.data, actorUserId: params.callerId })) inventory = true;
  }

  // 3 quater. V3.2-94 : les quêtes que le tour a changées reviennent comme avant.
  const quests = tour.questsBefore ? await restaurerQuetes(supabase, { avant: tour.questsBefore, callerId: params.callerId }) : 0;
  // V3.2-112 : les intrigues que le tour a changées (quête née, intrigue aidée ou déjouée) reviennent avec lui.
  const intriguesRemises = tour.intriguesBefore ? await restaurerIntrigues(supabase, { avant: tour.intriguesBefore, callerId: params.callerId }) : 0;
  // Et ce qu'une intrigue déjouée a écrit ailleurs : régime, frise, liens, attitudes.
  const effetsDefaits = tour.intrigueEffects ? await defaireEffetsDIntrigue(supabase, { worldId: campaign.world_id, effets: tour.intrigueEffects, callerId: params.callerId }) : 0;
  const intrigues = intriguesRemises + effetsDefaits;

  // 3 bis. ADR 0121 : le combat que l'attaque du tour a ouvert s'en va avec elle. La scène relevée au début du
  // tour le citait déjà (il s'ouvre avant le jet) : elle repart sans combat en cours.
  const combatsOuverts = [...combatsDuTour];
  for (const combatId of combatsOuverts) await deleteCombatById(supabase, combatId);
  if (combatsOuverts.length > 0 && scene) {
    const sceneAvant = zSceneState.safeParse(tour.before?.scene);
    if (sceneAvant.success && sceneAvant.data.activeCombatId !== null && combatsOuverts.includes(sceneAvant.data.activeCombatId)) {
      await putSceneState(supabase, { campaignId: params.campaignId, state: { ...sceneAvant.data, activeCombatId: null }, updatedBy: params.callerId });
    }
  }

  // 4. Le journal : une annulation s'ajoute, rien ne s'efface.
  const reverted = { entities, proposals, discoveries, facets, knowledge, deeds, marks, effects, state, scene, inventory, quests, intrigues, participants };
  await insertSessionEvent(supabase, {
    sessionId: session.id,
    seq: await nextEventSeq(supabase, session.id),
    kind: "system",
    actor: "player",
    actorUserId: params.callerId,
    payload: { __v: 1, undo_turn: { event_ids: tour.eventIds, from_seq: tour.startSeq, reverted } } as unknown as Json,
  });
  return { ok: true, undoneEventIds: tour.eventIds, reverted };
}
