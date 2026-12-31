import "server-only";
import { compagnonQuiSuit } from "@/src/core/rules/compagnonPrimitif";
import { enRoute } from "@/src/core/rules/compagnie";
import { suiveursAvecFamilier } from "@/src/core/rules/familier";
import { mortsQuiSuivent } from "@/src/core/rules/mortsAnimes";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { GameTime, SceneState } from "@/src/core/rules/scene";
import { marquerDites } from "@/src/core/rules/sceneLife";
import { getSceneState, putSceneState } from "@/src/server/repos/sceneStates";
import { setScene } from "@/src/server/services/soloScene";
import type { Viewer } from "@/src/core/visibility";
import { ajouterPiece, deciderPiece, pieceAncree } from "@/src/core/rules/rooms";
import { changerDePiece, pieceCourante, presentsIci } from "@/src/core/rules/scenePresence";
import { zRoomsBlockData, DEFAULT_ROOMS_BLOCK_DATA, type Room } from "@/src/core/schemas/blocks/rooms";
import { listBlocksByTypesForEntities } from "@/src/server/repos/blocks";
import { filtrerBlocsVisibles, createBlockWithData, updateBlockContent } from "@/src/server/services/blocks";
import { insertAiProposal } from "@/src/server/repos/aiProposals";
import type { Json } from "@/src/types/database";

type TypedClient = SupabaseClient<Database>;

/**
 * V3.2-31 — Après la narration : les allées et venues qu'elle a reçues sont
 * dites ; celles que le temps d'après va produire attendront le tour suivant.
 *
 * V4-20 : le temps du tour n'est plus fixé ici. La table du moteur
 * (`minutesDuGeste`) l'a compté avant le récit, avec la parole ; la durée
 * que l'IA proposait (`elapsed`) a quitté le schéma. Rend toujours `null`
 * (l'heure n'a pas bougé après le récit). Une lecture, une écriture
 * seulement s'il y avait quelque chose à dire.
 */
export async function advanceSceneAfterNarration(supabase: TypedClient, params: { campaignId: string; callerId: string }): Promise<GameTime | null> {
  const lue = await getSceneState(supabase, params.campaignId);
  if (!lue) return null;
  const scene = marquerDites(lue);
  if (scene !== lue) await putSceneState(supabase, { campaignId: params.campaignId, state: scene, updatedBy: params.callerId });
  return null;
}

/** Qui suit le personnage quand il quitte un endroit : lui-même, ceux que la phrase invite, son familier, ses gens et sa compagnie. */
export function quiSuitLePersonnage(scene: SceneState, playerEntityId: string, followers: string[]): Set<string> {
  // V3.2-220 : le familier suit son maître, sauf parti en éclaireur.
  // V4-97 : les personnes à gages suivent qui les paie, sans que le récit ait à le dire.
  const aGages = (scene.gages?.[playerEntityId] ?? []).map((e) => e.entityId);
  // V4-354 : et les membres de sa compagnie, sauf qui est resté à la ville.
  const siens = enRoute(scene.compagnies?.[playerEntityId]).map((m) => m.entityId);
  // V4-195 : les morts-vivants animés qui obéissent encore suivent leur maître.
  return new Set([playerEntityId, ...suiveursAvecFamilier(followers, scene.familiers?.[playerEntityId]), ...aGages, ...siens, ...mortsQuiSuivent(scene, playerEntityId), ...[compagnonQuiSuit(scene.compagnons, playerEntityId)].filter((x): x is string => x !== null)]);
}

/**
 * V3.2-19 — Un déplacement vers un lieu voisin, appliqué
 * par la même fonction que le panneau de scène (`setScene` : découverte du
 * lieu, météo fraîche, esquisses laissées derrière). Le lieu a déjà été
 * borné par le schéma (un des `lieuxVoisins` visibles) ; ici, le moteur
 * garde le personnage joué et les PNJ RÉELS présents qui le suivent, jamais
 * une esquisse (elle ne survit pas à son lieu) ni un absent. Rien en combat.
 * Rend vrai si la scène a changé de lieu.
 */
export async function moveSceneAfterNarration(
  supabase: TypedClient,
  params: { campaignId: string; worldId: string; callerId: string; playerEntityId: string; locationId: string; followers: string[]; sessionId?: string }
): Promise<boolean> {
  const scene = await getSceneState(supabase, params.campaignId);
  if (!scene || scene.activeCombatId || scene.locationId === params.locationId) return false;
  const suivent = quiSuitLePersonnage(scene, params.playerEntityId, params.followers);
  // V3.2-28 : seuls ceux de la même pièce peuvent suivre.
  const present = presentsIci(scene).map((p) => p.entityId).filter((id) => suivent.has(id));
  await setScene(supabase, { campaignId: params.campaignId, worldId: params.worldId, locationId: params.locationId, present, callerId: params.callerId, sessionId: params.sessionId, pcEntityId: params.playerEntityId });
  return true;
}

/**
 * V3.2-19 — Une pièce où entrer, ou d'où ressortir (V4-20 : lue dans la phrase par le moteur),
 * tranchée par le moteur (`deciderPiece`) : une pièce du wiki, une esquisse
 * déjà vue, ou une pièce nouvelle qui passe le contrôle. Quand une esquisse
 * doit entrer dans le wiki (seconde visite, ou le joueur la nomme), elle
 * s'ajoute au bloc « Pièces » de la page du lieu, sans relecture humaine
 * (décision de l'auteur, 25 novembre 2026), avec une ligne `ai_proposals`
 * déjà appliquée pour la trace (règle absolue 9).
 *
 * L'écriture passe par les mêmes barrières qu'une modification à la main
 * (`updateBlockContent`, `createBlockWithData` : droit d'écriture sur la
 * page). Si la personne qui joue ne peut pas modifier la page du lieu, la
 * pièce reste une esquisse dans la scène : rien n'est perdu, rien n'est
 * forcé. Rien en combat. Rend vrai si la pièce courante a changé.
 */
export async function applyRoomAfterNarration(
  supabase: TypedClient,
  params: {
    worldId: string;
    campaignId: string;
    callerId: string;
    viewer: Viewer;
    sessionEventId: string;
    playerAction: string;
    enter: { name: string; description?: string } | undefined;
    leave: boolean;
    /** V3.2-28 — le personnage joué, qui change toujours de pièce avec lui-même. */
    playerEntityId: string;
    /** V3.2-28 — les présents (PNJ réels ou esquisses) qui l'accompagnent ; déjà bornés aux présents de sa pièce par le schéma. */
    followers: string[];
    wikiRooms: Room[];
    locationName: string;
    neighbourNames: string[];
  }
): Promise<boolean> {
  const scene = await getSceneState(supabase, params.campaignId);
  if (!scene || scene.activeCombatId) return false;
  const decision = deciderPiece(scene, { enter: params.enter, leave: params.leave }, params);
  if (decision.refus) console.warn(`Pièce proposée refusée par le moteur (${decision.refus}) : ${params.enter?.name ?? ""}`);
  if (decision.scene === scene) return false;

  let next = decision.scene;
  // V3.2-28 : changer de pièce, c'est quitter ceux qui restent.
  if (decision.changed) {
    next = changerDePiece(next, {
      avant: pieceCourante(scene),
      apres: pieceCourante(next),
      suivent: [params.playerEntityId, ...suiveursAvecFamilier(params.followers, scene.familiers?.[params.playerEntityId]), ...mortsQuiSuivent(scene, params.playerEntityId), ...[compagnonQuiSuit(scene.compagnons, params.playerEntityId)].filter((x): x is string => x !== null)],
    });
  }
  if (decision.anchor && (await ancrerPiece(supabase, { ...params, locationId: scene.locationId, piece: decision.anchor }))) {
    next = pieceAncree(next, decision.anchor.name);
  }
  await putSceneState(supabase, { campaignId: params.campaignId, state: next, updatedBy: params.callerId });
  return decision.changed;
}

/** Ajoute la pièce au premier bloc « Pièces » que la personne voit sur la page du lieu, ou en crée un. Vrai si c'est écrit. */
async function ancrerPiece(
  supabase: TypedClient,
  params: { worldId: string; campaignId: string; callerId: string; viewer: Viewer; sessionEventId: string; locationId: string; piece: { name: string; description: string } }
): Promise<boolean> {
  const bloc = filtrerBlocsVisibles(await listBlocksByTypesForEntities(supabase, [params.locationId], ["rooms"]), params.viewer).sort((a, b) => a.display_order - b.display_order)[0];
  let ecrit = false;
  let blockId: string | null = null;
  if (bloc) {
    const lu = zRoomsBlockData.safeParse(bloc.data);
    if (!lu.success) return false;
    const saved = await updateBlockContent(supabase, {
      id: bloc.id,
      expectedVersion: bloc.version,
      display: bloc.display,
      data: ajouterPiece(lu.data, params.piece),
      visibilityLevel: bloc.visibility_level,
      visibilityScopeId: bloc.visibility_scope_id,
      changedBy: params.callerId,
      changeSource: "ai",
    });
    ecrit = saved.ok;
    blockId = bloc.id;
  } else {
    const created = await createBlockWithData(supabase, {
      entityId: params.locationId,
      blockType: "rooms",
      label: "Pièces",
      visibilityLevel: "players",
      visibilityScopeId: null,
      createdBy: params.callerId,
      data: ajouterPiece(DEFAULT_ROOMS_BLOCK_DATA, params.piece),
    });
    ecrit = created.ok;
  }
  if (!ecrit) return false;
  await insertAiProposal(supabase, {
    worldId: params.worldId,
    campaignId: params.campaignId,
    sessionEventId: params.sessionEventId,
    kind: blockId ? "update_block" : "create_block",
    targetEntityId: params.locationId,
    payload: { block_type: "rooms", block_id: blockId, room: params.piece } as unknown as Json,
    status: "applied",
    autoApplied: true,
    appliedAt: new Date().toISOString(),
  });
  return true;
}
