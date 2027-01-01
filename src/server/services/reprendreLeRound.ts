import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { ressourceQuiCanalise } from "@/src/core/rules/magie";
import { etatDuRoundRepris, sceneDuRoundRepris } from "@/src/core/rules/retourDUnRound";
import { EMPTY_TURN_USAGE } from "@/src/core/rules/rollWindow";
import { zSceneState, type SceneState } from "@/src/core/rules/scene";
import { suiteDuTour } from "@/src/core/rules/tourSolo";
import { tourDAvant, type UndoableTurn } from "@/src/core/rules/turnUndo";
import { facetteDeRumeur } from "@/src/core/reputation/rumeur";
import { zInventoryBlockData } from "@/src/core/schemas/blocks/inventory";
import { zRuntimeState } from "@/src/core/schemas/runtimeState";
import { deleteFeatureEffectsCreatedSince, deleteParticipantFeatureEffectsCreatedSince, listEffectsCreatedSince } from "@/src/server/repos/activeEffects";
import { getCombatById, updateCombat, updateCombatParticipant } from "@/src/server/repos/combats";
import { deleteNpcKnowledgeByFacets, deleteNpcKnowledgeBySourceEvents } from "@/src/server/repos/npcKnowledge";
import { deletePcDeedsBySourceEvents } from "@/src/server/repos/pcDeeds";
import { deletePcTitlesBySourceEvents } from "@/src/server/repos/pcTitles";
import { putRuntimeState } from "@/src/server/repos/runtimeState";
import { putSceneState } from "@/src/server/repos/sceneStates";
import { getOpenSessionForCampaign, insertSessionEvent, nextEventSeq, type SessionEventRow } from "@/src/server/repos/sessions";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import { journalCombatEvent } from "@/src/server/services/combats";
import { finDuJournal, versJournal } from "@/src/server/services/finDuJournal";
import { restoreInventory } from "@/src/server/services/inventoryActions";
import { getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { lireTourDuPj } from "@/src/server/services/turnBudgetWrite";
import { patchDeLaLigne, remettreLesPlaces } from "@/src/server/services/turnUndo";

type TypedClient = SupabaseClient<Database>;

/**
 * V5-41 (`specs/poignees-du-temps-et-de-la-matiere.md` §2.4) — « Remonter le
 * temps » : le combat revient au début du tour précédent de qui lance. Rien de
 * neuf n'est gardé pour cela : le journal relève déjà l'état d'avant chaque
 * tour, celui que lit « Annuler ce tour ». Deux moments : avant de payer, le
 * round se reprend-il (`leRoundSeReprend`) ; une fois le tour du sort écrit au
 * journal, tout revient (`reprendreLeRound`), et ce qui change est relevé pour
 * que le sort s'annule à son tour.
 *
 * Ce qui ne revient pas : les points payés, l'heure, ce que le personnage a
 * appris, et ce que le round a changé hors du combat (une quête, une page).
 *
 * Coût (docs/QUOTAS.md) : rien sans ce sort. Au lancer, le combat et la fin du
 * journal (cinq lectures) ; puis les mêmes, et une écriture et un événement par
 * ligne de combat changée.
 */
export interface Retour {
  event_ids: string[];
  from_seq: number;
}

async function leRound(supabase: TypedClient, p: { campaignId: string; entityId: string; /** Le tour du sort lui-même, déjà au journal. */ sauf?: string | null }) {
  const [lu, session] = await Promise.all([lireTourDuPj(supabase, p), getOpenSessionForCampaign(supabase, p.campaignId)]);
  if (!lu || !session) return null;
  const enCours = suiteDuTour(lu.budget, lu.stamp);
  const tourDe = (lignes: SessionEventRow[]): UndoableTurn | null => {
    const sort = lignes.find((l) => l.id === p.sauf);
    return tourDAvant(lignes.filter((l) => !sort || l.seq < sort.seq).map(versJournal), { combatId: lu.combatId, enCours });
  };
  // Les derniers tours suffisent toujours : le round d'avant est l'avant-dernier, au plus.
  const lignes = await finDuJournal(supabase, session.id, () => true);
  const tour = tourDe(lignes);
  const debut = tour && lignes.find((l) => l.id === tour.startId)?.created_at;
  return tour && debut ? { lu, session, tour, debut } : null;
}

/** Le round que ce sort reprendrait ; `null` : aucun, et rien ne se paie. */
export async function leRoundSeReprend(supabase: TypedClient, p: { campaignId: string; entityId: string }): Promise<Retour | null> {
  const r = await leRound(supabase, p);
  return r && zRuntimeState.safeParse(r.tour.before?.runtime).success && zSceneState.safeParse(r.tour.before?.scene).success ? { event_ids: r.tour.eventIds, from_seq: r.tour.startSeq } : null;
}

export async function reprendreLeRound(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; campaignId: string; callerId: string; scene: SceneState; eventId: string | null },
): Promise<{ scene: SceneState; faits: string[] } | null> {
  const { entityId, entityName } = p.ctx;
  const r = await leRound(supabase, { campaignId: p.campaignId, entityId, sauf: p.eventId });
  const avant = r?.tour.before;
  const [runtime, scene] = [zRuntimeState.safeParse(avant?.runtime), zSceneState.safeParse(avant?.scene)];
  const combat = r ? await getCombatById(supabase, r.lu.combatId) : null;
  if (!r || !avant || !combat || !runtime.success || !scene.success) return null;
  const { tour, debut, lu, session } = r;

  // 1. Les lignes du combat, chacune relevée au journal avant de changer.
  const relevees = new Map((tour.participantsBefore ?? []).filter((l) => l.combatId === combat.id).map((l) => [l.participantId, l.before]));
  for (const l of lu.lignes) {
    const b = relevees.get(l.id);
    // Le round se rejoue : le compte du tour des autres repart neuf, celui du personnage revient à son relevé.
    const turnUsage = (l.id === lu.ligne.id ? avant.turn_usage?.turn_usage : (b?.turn_usage ?? EMPTY_TURN_USAGE)) as Json;
    if (!b && l.id !== lu.ligne.id && JSON.stringify(l.turn_usage) === JSON.stringify(turnUsage)) continue;
    const apres = await updateCombatParticipant(supabase, l.id, { ...patchDeLaLigne(b ?? {}), turnUsage });
    await journalCombatEvent(supabase, combat, { target: "participant", targetId: l.id, before: l, after: apres, note: `Le round revient : ${l.label}`, actorUserId: p.callerId, restoreTurnUsage: true });
  }
  if (avant.places) await remettreLesPlaces(supabase, combat.id, avant.places);
  if (combat.round > 1) await updateCombat(supabase, combat.id, { round: combat.round - 1 });

  // 2. Les effets nés pendant le round s'en vont ; le journal les garde, pour une annulation du sort.
  const retires = await listEffectsCreatedSince(supabase, { entityId, campaignId: p.campaignId, since: debut });
  if (retires.length > 0) {
    await insertSessionEvent(supabase, { sessionId: session.id, seq: await nextEventSeq(supabase, session.id), kind: "rule_application", actor: "system", actorUserId: p.callerId, payload: { __v: 1, effects_removed: retires } as unknown as Json });
    await deleteFeatureEffectsCreatedSince(supabase, { entityId, campaignId: p.campaignId, since: debut });
    await deleteParticipantFeatureEffectsCreatedSince(supabase, { campaignId: p.campaignId, since: debut });
  }

  // 3. Le personnage, son sac, la scène.
  const maintenant = await getEntityRuntimeState(supabase, entityId, p.campaignId);
  const reserve = ressourceQuiCanalise(p.ctx.competences?.catalogue ?? [], p.ctx.sheet.resources)?.key ?? null;
  await putRuntimeState(supabase, { entityId, campaignId: p.campaignId, state: etatDuRoundRepris(runtime.data, maintenant, reserve) as unknown as Json });
  if (avant.inventory !== undefined) {
    const sac = avant.inventory === null ? null : zInventoryBlockData.safeParse(avant.inventory);
    if (sac === null || sac.success) await restoreInventory(supabase, { entityId, before: sac === null ? null : sac.data, actorUserId: p.callerId });
    else console.error("Inventaire relevé illisible, le round revient sans lui", entityId, sac.error.issues);
  }
  const revenue = sceneDuRoundRepris(scene.data, p.scene);
  await putSceneState(supabase, { campaignId: p.campaignId, state: revenue, updatedBy: p.callerId });

  // 4. Personne d'autre ne s'en souvient.
  const vise = { campaignId: p.campaignId, eventIds: tour.eventIds };
  const [hauts] = await Promise.all([deletePcDeedsBySourceEvents(supabase, vise), deleteNpcKnowledgeBySourceEvents(supabase, vise), deletePcTitlesBySourceEvents(supabase, vise)]);
  if (hauts.length > 0) await deleteNpcKnowledgeByFacets(supabase, { campaignId: p.campaignId, facets: hauts.map(facetteDeRumeur) });
  return { scene: revenue, faits: [`Le round revient : tout est comme au début du tour précédent de ${entityName}, blessures, places et sacs compris. Personne d'autre que ${entityName} ne se souvient de ce qui vient d'être effacé.`] };
}
