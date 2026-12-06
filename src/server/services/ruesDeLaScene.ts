import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { PartOfEdge } from "@/src/core/entity-tree/build-tree";
import { placeChain } from "@/src/core/entity-tree/placeChain";
import { advanceSceneTime, type SceneState } from "@/src/core/rules/scene";
import { passerEnVille, retenirLesTroncons } from "@/src/core/worldgen/ville/marcheEnVille";
import { grapheDesRues, minutesDeMarche } from "@/src/core/worldgen/ville/ruesDeVille";
import { lireLaVille } from "@/src/server/services/villeConnue";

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
