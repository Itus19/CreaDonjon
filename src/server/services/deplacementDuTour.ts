import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { PartOfEdge } from "@/src/core/entity-tree/build-tree";
import type { SceneState } from "@/src/core/rules/scene";
import { consentASuivre, invitesAuDeplacement, lireDeplacement, piecesDuPlanDuLieu, verbeDeDeplacement, type DeplacementLu, type PieceDuPlan } from "@/src/core/rules/deplacementLu";
import { pieceCourante, presentsIci } from "@/src/core/rules/scenePresence";
import { rueDuPlanCourant } from "@/src/core/worldgen/ville/marcheEnVille";
import { zRoomsBlockData, type Room } from "@/src/core/schemas/blocks/rooms";
import { pieceDoitEtreAncree } from "@/src/core/rules/rooms";
import type { Viewer } from "@/src/core/visibility";
import { DEPLACEMENT_FR } from "@/src/i18n/fr";
import { listBlocksByTypesForEntities } from "@/src/server/repos/blocks";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { listAttitudesTowardTarget } from "@/src/server/repos/psyche";
import { listPartOfRelationsForWorld } from "@/src/server/repos/relations";
import { listDiscoveriesForUser } from "@/src/server/repos/entityDiscoveries";
import { filtrerBlocsVisibles } from "@/src/server/services/blocks";
import { faireNaitreLesLieuxDeLaVille } from "@/src/server/services/lieuxDeLaVille";
import { applyRoomAfterNarration, moveSceneAfterNarration } from "@/src/server/services/narrationScene";
import { resolveMoveTargetsFromEdges } from "@/src/server/services/turnContext";
import { lireLaVille } from "@/src/server/services/villeConnue";
import { buildViewerForWorld } from "@/src/server/services/visibility";

type TypedClient = SupabaseClient<Database>;

/** Ce que le moteur a lu de la phrase, avec ce qu'il lui faut pour l'appliquer. */
export interface LectureDuDeplacement {
  lu: Exclude<DeplacementLu, null>;
  viewer: Viewer;
  locationName: string;
  neighbourNames: string[];
  wikiRooms: Room[];
  /** La pièce du plan à faire naître, quand le wiki ne l'a pas (`lu.nouvelle`). */
  pieceDuPlan: PieceDuPlan | null;
}

/**
 * V4-20 — Le déplacement que la phrase dit, lu AVANT le récit. Rien sans
 * verbe de mouvement (`verbeDeDeplacement`, sans lecture) ; sinon, les
 * lieux accessibles que la personne voit (`resolveMoveTargets`), le lieu qui
 * contient celui-ci et les pièces visibles du lieu. Rend `null` quand rien
 * ne bouge, en combat, sur la route, ou quand la phrase ne nomme rien.
 *
 * Coût, seulement pour une phrase de mouvement : le lecteur (une à deux
 * requêtes), les arêtes `part_of`, la visibilité et les noms des voisins
 * (trois), les blocs « Pièces » du lieu et son nom (deux).
 *
 * V4-363 : une partie d'avant peut se trouver dans une ville de la carte sans
 * aucun lieu ; ils naissent ici, une seule fois. Et quand la phrase désigne
 * plusieurs lieux (« je vais à l'auberge », la ville en a deux), le seul où le
 * personnage est déjà entré l'emporte : une lecture des découvertes, dans ce
 * cas seulement.
 */
export async function lireLeDeplacementDuTour(
  supabase: TypedClient,
  p: { scene: SceneState; text: string; worldId: string; campaignId: string; callerId: string },
): Promise<LectureDuDeplacement | null> {
  const { scene } = p;
  if (scene.activeCombatId || scene.voyage || !verbeDeDeplacement(p.text, DEPLACEMENT_FR)) return null;
  const viewer = await buildViewerForWorld(supabase, p.worldId, p.callerId);
  const [aretes, lieuIci, blocs] = await Promise.all([
    listPartOfRelationsForWorld(supabase, p.worldId),
    listEntitiesByIds(supabase, [scene.locationId]).then((rows) => rows[0] ?? null),
    listBlocksByTypesForEntities(supabase, [scene.locationId], ["rooms"]),
  ]);
  if (!lieuIci) return null;
  const edges = await avecLesLieuxDeLaVille(supabase, { ...p, edges: aretes });
  const lieux = await resolveMoveTargetsFromEdges(supabase, scene.locationId, viewer, edges);
  // Dans la rue d'une ville, on est déjà dehors : « dans la rue » ne mène pas plus loin.
  const parents = edges.filter((e) => e.source_entity_id === scene.locationId).map((e) => e.target_entity_id);
  const parentId = rueDuPlanCourant(scene) ? null : (parents.find((id) => lieux.some((l) => l.id === id)) ?? null);
  const wikiRooms = filtrerBlocsVisibles(blocs, viewer)
    .sort((a, b) => a.display_order - b.display_order)
    .flatMap((b) => {
      const lu = zRoomsBlockData.safeParse(b.data);
      if (!lu.success) console.warn(`Bloc « Pièces » illisible sur ${scene.locationId}, ignoré pour le déplacement`);
      return lu.success ? lu.data.rooms : [];
    });
  const esquisses = (scene.roomSketches ?? []).filter((s) => s.locationId === scene.locationId);
  const life = scene.life && scene.life.locationId === scene.locationId ? scene.life : null;
  const piecesDuPlan = piecesDuPlanDuLieu(life?.placeType ?? null);
  const lire = (parmi: typeof lieux) =>
    lireDeplacement(
      p.text,
      { ici: { id: lieuIci.id, name: lieuIci.name }, lieux: parmi, parentId, pieces: [...wikiRooms, ...esquisses], piecesDuPlan, pieceCourante: pieceCourante(scene) },
      DEPLACEMENT_FR,
    );
  let lu = lire(lieux);
  if (lu?.kind === "ambigu") {
    const vus = await listDiscoveriesForUser(supabase, p.campaignId, p.callerId);
    const familier = lire(lieux.filter((l) => vus.has(l.id) && vus.get(l.id) !== "mentioned"));
    if (familier?.kind === "lieu") lu = familier;
  }
  if (!lu) return null;
  return {
    lu,
    viewer,
    locationName: lieuIci.name,
    neighbourNames: lieux.map((l) => l.name),
    wikiRooms,
    pieceDuPlan: lu.kind === "piece" && lu.nouvelle ? (piecesDuPlan.find((x) => x.name === lu.name) ?? null) : null,
  };
}

/** Les arêtes, avec celles des lieux qui naissent quand le personnage se tient dans une ville de la carte qui n'en a aucun. Rien de lu ailleurs. */
async function avecLesLieuxDeLaVille(supabase: TypedClient, p: { scene: SceneState; worldId: string; callerId: string; edges: PartOfEdge[] }): Promise<PartOfEdge[]> {
  const { scene, edges } = p;
  if (scene.street?.townId !== scene.locationId || edges.some((e) => e.target_entity_id === scene.locationId)) return edges;
  const ville = await lireLaVille(supabase, { locationId: scene.locationId, edges });
  return ville ? [...edges, ...(await faireNaitreLesLieuxDeLaVille(supabase, { worldId: p.worldId, userId: p.callerId, ville }))] : edges;
}

/**
 * Les présents que la phrase invite et qui y consentent (assez amicaux, ou
 * qui défendent le personnage), et une phrase pour ceux qui restent. Les
 * compagnons du groupe (familier, personnes à gages, morts animés) suivent
 * d'office : `moveSceneAfterNarration` et `applyRoomAfterNarration` les
 * ajoutent. Coût : les noms des présents, puis leurs attitudes, seulement
 * quand la phrase invite quelqu'un.
 */
async function quiSuit(supabase: TypedClient, p: { scene: SceneState; text: string; campaignId: string; pcEntityId: string }): Promise<{ suivent: string[]; faits: string[] }> {
  const ids = presentsIci(p.scene).map((x) => x.entityId).filter((id) => id !== p.pcEntityId);
  if (ids.length === 0) return { suivent: [], faits: [] };
  const noms = await listEntitiesByIds(supabase, ids);
  const invites = invitesAuDeplacement(p.text, noms.map((e) => ({ id: e.id, nom: e.name })), DEPLACEMENT_FR);
  if (invites.length === 0) return { suivent: [], faits: [] };
  const attitudes = new Map((await listAttitudesTowardTarget(supabase, { campaignId: p.campaignId, sourceEntityIds: invites, targetEntityId: p.pcEntityId })).map((a) => [a.source_entity_id, a.axes]));
  const esprits = p.scene.combatMinds?.esprits ?? {};
  const suivent: string[] = [];
  const faits: string[] = [];
  for (const id of invites) {
    const axes = attitudes.get(id);
    const amitie = typeof axes === "object" && axes !== null && !Array.isArray(axes) && typeof axes.friendship_hostility === "number" ? axes.friendship_hostility : null;
    const esprit = esprits[id];
    if (consentASuivre({ amitie, defendLePj: esprit?.but === "defendre" && esprit.protege === p.pcEntityId })) suivent.push(id);
    else faits.push(`${noms.find((e) => e.id === id)?.name ?? "Le présent invité"} ne suit pas le personnage.`);
  }
  return { suivent, faits };
}

/**
 * Applique la lecture : un lieu par `moveSceneAfterNarration` (la même
 * fonction que le panneau de scène : découverte, rues de la ville, vie du
 * lieu), une pièce par `applyRoomAfterNarration` (le wiki, une esquisse, ou
 * la pièce du plan qui naît en esquisse). Écrit la scène. Rend les faits
 * que le récit reçoit comme établis, et si la scène a bougé.
 */
export async function appliquerLeDeplacement(
  supabase: TypedClient,
  p: { lecture: LectureDuDeplacement; scene: SceneState; text: string; worldId: string; campaignId: string; callerId: string; pcEntityId: string; sessionEventId: string | null; sessionId?: string },
): Promise<{ faits: string[]; bouge: boolean }> {
  const { lu } = p.lecture;
  if (lu.kind === "ambigu") {
    return { faits: [`Plusieurs endroits répondent à la phrase (${lu.noms.join(", ")}) : le personnage ne bouge pas. Précise lequel.`], bouge: false };
  }
  const suite = await quiSuit(supabase, { scene: p.scene, text: p.text, campaignId: p.campaignId, pcEntityId: p.pcEntityId });
  if (lu.kind === "lieu") {
    const bouge = await moveSceneAfterNarration(supabase, { campaignId: p.campaignId, worldId: p.worldId, callerId: p.callerId, playerEntityId: p.pcEntityId, locationId: lu.id, followers: suite.suivent, ...(p.sessionId ? { sessionId: p.sessionId } : {}) });
    return { faits: bouge ? [`Le personnage se rend à : ${lu.name}.`, ...suite.faits] : [], bouge };
  }
  if (!p.sessionEventId) return { faits: [], bouge: false };
  const enter = lu.kind === "piece" ? { name: lu.name, ...(p.lecture.pieceDuPlan ? { description: p.lecture.pieceDuPlan.description } : {}) } : undefined;
  const bouge = await applyRoomAfterNarration(supabase, {
    worldId: p.worldId,
    campaignId: p.campaignId,
    callerId: p.callerId,
    viewer: p.lecture.viewer,
    sessionEventId: p.sessionEventId,
    playerAction: p.text,
    enter,
    leave: lu.kind === "sortir_piece",
    playerEntityId: p.pcEntityId,
    followers: suite.suivent,
    wikiRooms: p.lecture.wikiRooms,
    locationName: p.lecture.locationName,
    neighbourNames: p.lecture.neighbourNames,
  });
  if (!bouge) return { faits: [], bouge: false };
  const fait = lu.kind === "piece" ? `Le personnage passe dans la pièce : ${lu.name}.` : `Le personnage ressort de la pièce, dans ${p.lecture.locationName}.`;
  return { faits: [fait, ...suite.faits], bouge: true };
}

/**
 * V3.2-19 — Dans une pièce esquissée, la personne la nomme (« je fouille la
 * cuisine ») : elle entre dans le wiki (`pieceDoitEtreAncree`). Le récit le
 * faisait après coup ; le moteur le fait dans le tour. Aucune lecture quand
 * la phrase ne la nomme pas.
 */
export async function ancrerLaPieceEsquissee(
  supabase: TypedClient,
  p: { scene: SceneState; text: string; worldId: string; campaignId: string; callerId: string; pcEntityId: string; sessionEventId: string | null },
): Promise<boolean> {
  const room = p.scene.room;
  if (!room || room.anchored || !p.sessionEventId) return false;
  const esquisse = (p.scene.roomSketches ?? []).find((s) => s.locationId === p.scene.locationId && s.name === room.name);
  if (!esquisse || !pieceDoitEtreAncree(esquisse, p.text)) return false;
  const viewer = await buildViewerForWorld(supabase, p.worldId, p.callerId);
  const [lieuIci, blocs] = await Promise.all([
    listEntitiesByIds(supabase, [p.scene.locationId]).then((rows) => rows[0] ?? null),
    listBlocksByTypesForEntities(supabase, [p.scene.locationId], ["rooms"]),
  ]);
  if (!lieuIci) return false;
  const wikiRooms = filtrerBlocsVisibles(blocs, viewer).flatMap((b) => {
    const lu = zRoomsBlockData.safeParse(b.data);
    return lu.success ? lu.data.rooms : [];
  });
  await applyRoomAfterNarration(supabase, {
    worldId: p.worldId,
    campaignId: p.campaignId,
    callerId: p.callerId,
    viewer,
    sessionEventId: p.sessionEventId,
    playerAction: p.text,
    enter: undefined,
    leave: false,
    playerEntityId: p.pcEntityId,
    followers: [],
    wikiRooms,
    locationName: lieuIci.name,
    neighbourNames: [],
  });
  return true;
}
