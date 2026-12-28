import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { enHeures, validerRendezVous, type LigneAgenda, type RefusRendezVous, type RendezVousPropose } from "@/src/core/worldgen/agenda";
import { inscrireDansLaVie } from "@/src/core/rules/sceneLife";
import { insertAiProposal } from "@/src/server/repos/aiProposals";
import { deleteAgenda, deletePastAgenda, insertAgenda, listActiveAgenda, type LigneAgendaRow } from "@/src/server/repos/lifeAgenda";
import { getSceneState, putSceneState } from "@/src/server/repos/sceneStates";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { isWorldAdmin } from "@/src/server/services/permissions";

type TypedClient = SupabaseClient<Database>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * V3.2-32 — Inscrire une ligne d'agenda déjà validée : la table, puis la scène
 * si elle vit (la présence se recalcule toujours sans requête), et les lignes
 * passées de la partie s'effacent au passage (§5.1).
 */
async function inscrire(
  supabase: TypedClient,
  params: { campaignId: string; callerId: string; ligne: LigneAgenda; source: LigneAgendaRow["source"]; proposalId: string | null }
): Promise<LigneAgendaRow> {
  const row = await insertAgenda(supabase, { campaignId: params.campaignId, ligne: params.ligne, source: params.source, proposalId: params.proposalId });
  const scene = await getSceneState(supabase, params.campaignId);
  if (scene) {
    await deletePastAgenda(supabase, { campaignId: params.campaignId, now: enHeures(scene.time) });
    if (scene.life) await putSceneState(supabase, { campaignId: params.campaignId, state: inscrireDansLaVie(scene, params.ligne), updatedBy: params.callerId });
  }
  return row;
}

/**
 * Un présent accepte un rendez-vous que le moteur a tiré de la phrase (V4-22) :
 * le moteur juge la personne, le lieu et le créneau (`validerRendezVous`), puis
 * inscrit le rendez-vous ou consigne le refus dans `ai_proposals`
 * (`set_agenda`, `rejected`, avec la raison).
 *
 * Réservé au MJ du monde, comme tout ce qui écrit un secret du MJ.
 * Coût : une lecture de la scène, deux ou trois écritures quand le
 * rendez-vous passe, une seule quand il est refusé.
 */
export async function inscrireRendezVous(
  supabase: TypedClient,
  params: {
    worldId: string;
    campaignId: string;
    sessionEventId: string;
    callerId: string;
    propose: RendezVousPropose;
    personnes: readonly string[];
    lieux: readonly string[];
  }
): Promise<{ ok: true; ligne: LigneAgendaRow } | { ok: false; raison: RefusRendezVous | "forbidden" | "sans_scene" }> {
  if (!(await isWorldAdmin(supabase, { worldId: params.worldId, userId: params.callerId }))) return { ok: false, raison: "forbidden" };
  const scene = await getSceneState(supabase, params.campaignId);
  if (!scene) return { ok: false, raison: "sans_scene" };

  const verdict = validerRendezVous(params.propose, { maintenant: scene.time, personnes: params.personnes, lieux: params.lieux });
  const cible = UUID.test(params.propose.who) ? params.propose.who : null;
  const commun = { worldId: params.worldId, campaignId: params.campaignId, sessionEventId: params.sessionEventId, kind: "set_agenda" as const, targetEntityId: cible };
  if (!verdict.ok) {
    await insertAiProposal(supabase, { ...commun, payload: { schedule: params.propose } as unknown as Json, status: "rejected", validationErrors: { raison: verdict.raison } as Json });
    return { ok: false, raison: verdict.raison };
  }
  const proposal = await insertAiProposal(supabase, {
    ...commun,
    payload: { schedule: params.propose, ligne: verdict.ligne } as unknown as Json,
    status: "applied",
    autoApplied: true,
    appliedAt: new Date().toISOString(),
  });
  const ligne = await inscrire(supabase, { campaignId: params.campaignId, callerId: params.callerId, ligne: verdict.ligne, source: "ai", proposalId: proposal.id });
  return { ok: true, ligne };
}

/**
 * La saisie à la main du MJ (§5.1) : un rendez-vous ou un état, pour une
 * entité du monde ou une personne calculée. La personne et le lieu doivent
 * exister dans ce monde ; la RLS tranche le droit d'écrire.
 */
export async function ajouterAuAgenda(
  supabase: TypedClient,
  params: { worldId: string; campaignId: string; callerId: string; ligne: LigneAgenda }
): Promise<{ ok: true; ligne: LigneAgendaRow } | { ok: false; raison: "personne_inconnue" | "lieu_inconnu" }> {
  const ids = [...("entityId" in params.ligne.who ? [params.ligne.who.entityId] : []), ...(params.ligne.placeId ? [params.ligne.placeId] : [])];
  const trouves = new Map((await listEntitiesByIds(supabase, ids)).filter((e) => e.world_id === params.worldId).map((e) => [e.id, e]));
  if ("entityId" in params.ligne.who && !trouves.has(params.ligne.who.entityId)) return { ok: false, raison: "personne_inconnue" };
  if (params.ligne.placeId && !trouves.has(params.ligne.placeId)) return { ok: false, raison: "lieu_inconnu" };
  const ligne = await inscrire(supabase, { campaignId: params.campaignId, callerId: params.callerId, ligne: params.ligne, source: "gm", proposalId: null });
  return { ok: true, ligne };
}

/** L'agenda encore valable de la partie, pour l'écran du MJ. */
export async function lireAgenda(supabase: TypedClient, params: { campaignId: string }): Promise<LigneAgendaRow[]> {
  const scene = await getSceneState(supabase, params.campaignId);
  return listActiveAgenda(supabase, { campaignId: params.campaignId, now: scene ? enHeures(scene.time) : 0 });
}

/** Retire une ligne ; la scène l'oublie aussi. */
export async function retirerDeLAgenda(supabase: TypedClient, params: { campaignId: string; callerId: string; id: string }): Promise<boolean> {
  const retire = await deleteAgenda(supabase, { campaignId: params.campaignId, id: params.id });
  if (!retire) return false;
  const scene = await getSceneState(supabase, params.campaignId);
  if (scene?.life) {
    const restantes = await listActiveAgenda(supabase, { campaignId: params.campaignId, now: enHeures(scene.time) });
    const agenda = restantes.map(({ who, kind, placeId, startsAt, endsAt, reason }) => ({ who, kind, placeId, startsAt, endsAt, reason }));
    await putSceneState(supabase, { campaignId: params.campaignId, state: { ...scene, life: { ...scene.life, agenda } }, updatedBy: params.callerId });
  }
  return true;
}
