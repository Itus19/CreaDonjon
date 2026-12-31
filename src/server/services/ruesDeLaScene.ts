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
import { estUnCulteCache } from "@/src/core/worldgen/lieuxDeCulte";
import { estCache } from "@/src/core/worldgen/lieuxDuVice";
import { faireNaitreLesLieuxDeLaVille } from "@/src/server/services/lieuxDeLaVille";
import { lireLaVille, type VilleDuLieu } from "@/src/server/services/villeConnue";
import { espacesDesRues, placeANoter } from "@/src/core/worldgen/ville/lieuxDuPlan";
import { PLACES_NOTEES_MAX, type PlaceNotee } from "@/src/core/worldgen/ville/placesNotees";
import { updateBlockContent } from "@/src/server/services/blocks";

type TypedClient = SupabaseClient<Database>;

/**
 * V5-13 (ADR 0222, point 5) — une page fixe sa place : au premier lieu où l'on
 * entre, la page de la ville note où se tient chacun de ses lieux. Ensuite le
 * plan peut changer autour d'eux. Une ville sans site garde l'ancien tirage :
 * rien à noter. Une écriture refusée ne coûte rien : la prochaine visite notera.
 */
async function noterLesPlaces(supabase: TypedClient, ville: VilleDuLieu, userId: string): Promise<Record<string, PlaceNotee>> {
  const { bloc, settlement } = ville;
  if (!settlement.site) return settlement.places ?? {};
  const espaces = espacesDesRues(ville.plan);
  const { epingles } = ville.main;
  // V5-14 : une épingle du MJ l'emporte et ne se note pas : la retirer rend au lieu la place qu'il avait.
  const epinglees = Object.fromEntries([...ville.batiments].filter(([id]) => epingles.has(id)).map(([id, b]) => [id, placeANoter(ville.plan, espaces, b)] as const));
  const notees = settlement.places ?? {};
  const neuves = [...ville.batiments].filter(([id]) => !notees[id] && !epingles.has(id)).map(([id, b]) => [id, placeANoter(ville.plan, espaces, b)] as const);
  if (neuves.length === 0) return { ...notees, ...epinglees };
  const places = Object.fromEntries([...Object.entries(notees), ...neuves].slice(0, PLACES_NOTEES_MAX));
  try {
    const ecrit = await updateBlockContent(supabase, {
      id: bloc.id,
      expectedVersion: bloc.version,
      display: bloc.display,
      data: { ...settlement, places },
      visibilityLevel: bloc.visibility_level,
      visibilityScopeId: bloc.visibility_scope_id,
      changedBy: userId,
    });
    if (!ecrit.ok) console.warn("Places des lieux non notées", ville.townId, ecrit.reason);
  } catch (e) {
    console.error("Places des lieux non notées", ville.townId, e);
  }
  return { ...places, ...epinglees };
}

/**
 * V3.2-163 (ADR 0132) — la scène vient de changer de lieu : si c'est dans une
 * ville, le personnage marche par ses rues. Sortir d'un lieu le pose sur le
 * tronçon devant sa porte ; aller vers un lieu de la ville suit le plus court
 * chemin depuis son tronçon, fait avancer l'heure du temps de marche et
 * retient les tronçons parcourus. Hors d'une ville, la rue est oubliée (les
 * tronçons parcourus restent, par ville).
 *
 * V4-363 : dans les rues d'une ville née de la carte, les lieux qui lui
 * manquent (auberge, marché…) naissent d'abord, une seule fois ; un échec ne
 * retient pas le personnage.
 *
 * La scène n'est pas écrite ici : l'appelant (`setScene`) l'écrit. Coût : la
 * lecture de la ville (`lireLaVille`, une à trois lectures), seulement au
 * changement de lieu, une relecture quand des lieux viennent de naître, et une
 * écriture quand un lieu n'a pas encore sa place notée (V5-13) ; le
 * plan se retire de sa graine, en mémoire.
 */
export async function marcherEnVille(supabase: TypedClient, params: { scene: SceneState; avant: string | null; edges: PartOfEdge[]; worldId: string; userId: string }): Promise<SceneState> {
  const { scene } = params;
  let { edges } = params;
  let ville = await lireLaVille(supabase, { locationId: scene.locationId, edges });
  if (!ville) return scene.street || scene.batiment ? { ...scene, street: undefined, batiment: undefined } : scene;
  if (scene.locationId === ville.townId) {
    try {
      const nes = await faireNaitreLesLieuxDeLaVille(supabase, { worldId: params.worldId, userId: params.userId, ville });
      if (nes.length > 0) {
        edges = [...edges, ...nes];
        ville = (await lireLaVille(supabase, { locationId: scene.locationId, edges })) ?? ville;
      }
    } catch (e) {
      console.error("Lieux de la ville non nés à l'arrivée", ville.townId, e);
    }
  }

  const lieux = new Set(ville.lieux.map((l) => l.id));
  const lieuDe = (chain: readonly string[]) => chain.find((id) => lieux.has(id)) ?? null;
  const chaineAvant = params.avant ? placeChain(params.avant, edges) : [];
  const avantDansLaVille = chaineAvant.includes(ville.townId);
  const ici = lieuDe(ville.chain);
  // Un lieu dans un lieu (la chambre d'une auberge qui aurait sa page) n'a pas tout le bâtiment : il garde l'ancien tirage.
  const place = ici !== null ? (await noterLesPlaces(supabase, ville, params.userId))[ici] : undefined;
  const batiment = place && ici === scene.locationId ? { locationId: ici, w: place.w, d: place.d, street: place.street } : undefined;
  const passage = passerEnVille({
    plan: ville.plan,
    graphe: grapheDesRues(ville.plan),
    batiments: ville.batiments,
    townId: ville.townId,
    avant: scene.street,
    lieuDAvant: avantDansLaVille ? lieuDe(chaineAvant) : null,
    avantEtaitLaVille: params.avant === ville.townId,
    lieuDApres: ici,
  });
  if (!passage) return scene.batiment || batiment ? { ...scene, batiment } : scene;

  let next: SceneState = { ...scene, batiment, street: passage.rue, streetsWalked: retenirLesTroncons(scene.streetsWalked, ville.townId, passage.parcourus) };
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
  // V4-217, V4-326 : un lieu que la loi interdit n'a pas d'enseigne, celui d'une foi pourchassée non plus.
  const enseignes = enseignesRemarquees(pas.rue, ville.lieux.filter((l) => !estCache(ville.settlement, l.type) && !estUnCulteCache(ville.settlement, l)), connus);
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
