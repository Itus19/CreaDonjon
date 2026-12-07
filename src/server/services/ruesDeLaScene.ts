import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { PartOfEdge } from "@/src/core/entity-tree/build-tree";
import { placeChain } from "@/src/core/entity-tree/placeChain";
import { advanceSceneTime, type SceneState } from "@/src/core/rules/scene";
import { passerEnVille, retenirLesTroncons, rueDuPlanCourant } from "@/src/core/worldgen/ville/marcheEnVille";
import { enseignesRemarquees, flanerVers, type CibleDeFlanerie } from "@/src/core/worldgen/ville/flanerie";
import { esquissesIci, presentsIci } from "@/src/core/rules/scenePresence";
import { listPartOfRelationsForWorld } from "@/src/server/repos/relations";
import { discoverEntity, listDiscoveredEntityIds } from "@/src/server/services/discoveries";
import { grapheDesRues, minutesDeMarche } from "@/src/core/worldgen/ville/ruesDeVille";
import { lireLaVille } from "@/src/server/services/villeConnue";
import { getSceneState, putSceneState } from "@/src/server/repos/sceneStates";

type TypedClient = SupabaseClient<Database>;

/**
 * V3.2-163 (ADR 0132) — la scène vient de changer de lieu : si c'est dans une
 * ville, le personnage marche par ses rues. Sortir d'un lieu le pose sur le
 * tronçon devant sa porte ; aller vers un lieu de la ville suit le plus court
 * chemin depuis son tronçon, fait avancer l'heure du temps de marche et
 * retient les tronçons parcourus. Hors d'une ville, la rue est oubliée (les
 * tronçons parcourus restent, par ville).
 *
 * Rien n'est écrit ici : l'appelant (`setScene`) écrit la scène. Coût : la
 * lecture de la ville (`lireLaVille`, une à trois lectures), seulement au
 * changement de lieu ; le plan se retire de sa graine, en mémoire.
 */
export async function marcherEnVille(supabase: TypedClient, params: { scene: SceneState; avant: string | null; edges: PartOfEdge[] }): Promise<SceneState> {
  const { scene, edges } = params;
  const ville = await lireLaVille(supabase, { locationId: scene.locationId, edges });
  if (!ville) return scene.street ? { ...scene, street: undefined } : scene;

  const lieux = new Set(ville.lieux.map((l) => l.id));
  const lieuDe = (chain: readonly string[]) => chain.find((id) => lieux.has(id)) ?? null;
  const chaineAvant = params.avant ? placeChain(params.avant, edges) : [];
  const avantDansLaVille = chaineAvant.includes(ville.townId);
  const passage = passerEnVille({
    plan: ville.plan,
    graphe: grapheDesRues(ville.plan),
    batiments: ville.batiments,
    townId: ville.townId,
    avant: scene.street,
    lieuDAvant: avantDansLaVille ? lieuDe(chaineAvant) : null,
    avantEtaitLaVille: params.avant === ville.townId,
    lieuDApres: lieuDe(ville.chain),
  });
  if (!passage) return scene;

  let next: SceneState = { ...scene, street: passage.rue, streetsWalked: retenirLesTroncons(scene.streetsWalked, ville.townId, passage.parcourus) };
  // De retour dans la rue : les places d'un passage d'avant ne valent plus, on sort d'une porte
  // (les positions ne distinguent pas les tronçons, seulement le lieu et la pièce).
  if (scene.locationId === ville.townId && params.avant !== ville.townId && scene.positions?.locationId === ville.townId) {
    next = { ...next, positions: undefined };
  }
  const minutes = minutesDeMarche(passage.metres);
  return minutes > 0 ? advanceSceneTime(next, minutes) : next;
}

const REFUS_DE_FLANERIE = {
  pas_de_rue: "Le personnage cherche une rue par là : il n'y en a pas, il reste où il est.",
  pas_de_place: "Cette ville n'a pas de place : le personnage reste où il est.",
  deja_la: "Le personnage y est déjà.",
} as const;

/**
 * V3.2-171 — Flâner : le personnage passe de son tronçon de rue à un autre
 * (une direction, la place, la porte de la ville, la suite de la rue, ou un
 * tronçon voisin que le récit propose). Le moteur choisit le tronçon
 * (`flanerVers`), avance l'heure du temps de marche et retient les tronçons
 * parcourus. Ceux qui suivent (`suivent`) changent de tronçon avec lui ; les
 * autres présents restent derrière, et les esquisses aussi. Les lieux à
 * enseigne dont la porte donne sur le nouveau tronçon passent `mentioned`.
 *
 * Rend la scène d'après (non écrite : l'appelant l'écrit) et la phrase pour
 * le récit, ou la scène inchangée et un refus. Rien hors de la rue ni en
 * combat. Coût : les arêtes `part_of`, la ville (`lireLaVille`), les
 * découvertes, puis une écriture par enseigne nouvelle.
 */
export async function flanerDansLaScene(
  supabase: TypedClient,
  params: { scene: SceneState; cible: CibleDeFlanerie; worldId: string; campaignId: string; userId: string; suivent: readonly string[] },
): Promise<{ scene: SceneState; fait: string | null; bouge: boolean }> {
  const { scene } = params;
  const rue = rueDuPlanCourant(scene);
  if (!rue || scene.activeCombatId) return { scene, fait: null, bouge: false };
  const edges = await listPartOfRelationsForWorld(supabase, params.worldId);
  const ville = await lireLaVille(supabase, { locationId: scene.locationId, edges });
  if (!ville || ville.townId !== rue.townId) return { scene, fait: null, bouge: false };
  const pas = flanerVers({ plan: ville.plan, graphe: grapheDesRues(ville.plan), batiments: ville.batiments, rue, cible: params.cible });
  if ("refus" in pas) return { scene, fait: REFUS_DE_FLANERIE[pas.refus], bouge: false };

  const suivent = new Set(params.suivent);
  const restent = new Set([...presentsIci(scene).map((p) => p.entityId), ...esquissesIci(scene).map((s) => s.id)].filter((id) => !suivent.has(id)));
  let next: SceneState = {
    ...scene,
    street: pas.rue,
    streetsWalked: retenirLesTroncons(scene.streetsWalked, ville.townId, pas.parcourus),
    positions: undefined,
    present: scene.present.filter((p) => !restent.has(p.entityId)),
    sketches: scene.sketches.filter((s) => !restent.has(s.id)),
  };
  const minutes = minutesDeMarche(pas.metres);
  if (minutes > 0) next = advanceSceneTime(next, minutes);

  const connus = await listDiscoveredEntityIds(supabase, params.campaignId, params.userId);
  const enseignes = enseignesRemarquees(pas.rue, ville.lieux, connus);
  for (const entityId of enseignes) {
    await discoverEntity(supabase, { campaignId: params.campaignId, userId: params.userId, entityId, level: "mentioned" });
  }
  const noms = new Map(ville.lieux.map((l) => [l.id, l.name]));
  const ou = pas.rue.template === "place" ? "jusqu'à la place" : "jusqu'à une autre rue";
  const vues = enseignes.map((id) => noms.get(id)).filter((n): n is string => Boolean(n));
  const fait = [
    `Le personnage marche ${minutes} minute${minutes > 1 ? "s" : ""} par les rues, ${ou}.`,
    vues.length > 0 ? `En passant, il remarque l'enseigne de : ${vues.join(", ")}.` : null,
  ]
    .filter((x): x is string => x !== null)
    .join(" ");
  return { scene: next, fait, bouge: true };
}

/**
 * V3.2-171 — La flânerie que la narration propose (`walk_street`), APRÈS elle
 * et après l'horloge : la scène est relue, passée par `flanerDansLaScene`, et
 * écrite si le personnage a bougé. Rend vrai s'il a bougé.
 */
export async function flanerApresLaNarration(
  supabase: TypedClient,
  params: { campaignId: string; worldId: string; userId: string; streetId: string; suivent: readonly string[] },
): Promise<boolean> {
  const scene = await getSceneState(supabase, params.campaignId);
  if (!scene) return false;
  const pas = await flanerDansLaScene(supabase, { scene, cible: { kind: "troncon", id: params.streetId }, worldId: params.worldId, campaignId: params.campaignId, userId: params.userId, suivent: params.suivent });
  if (!pas.bouge) return false;
  await putSceneState(supabase, { campaignId: params.campaignId, state: pas.scene, updatedBy: params.userId });
  return true;
}
