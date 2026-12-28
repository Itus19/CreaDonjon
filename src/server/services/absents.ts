import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { ABSENTS_MAX, absentsDeLaVille, rattachesALaVille, type Absent } from "@/src/core/worldgen/testimony";
import { notablesOfCity } from "@/src/core/intrigues/notables";
import type { SceneState } from "@/src/core/rules/scene";
import { listEntitiesByKinds } from "@/src/server/repos/entities";
import { listNotablePagesForCity, listPartOfRelationsForWorld, listPlaceLinksForWorld } from "@/src/server/repos/relations";
import { prochesDontParler } from "@/src/server/services/famillesDeLaScene";

type TypedClient = SupabaseClient<Database>;

/** V4-238 — Les proches dont on peut parler : trois par présent, huit en tout, pour ne pas noyer les absents de la ville. */
const PROCHES_PAR_PRESENT = 3;
const PROCHES_MAX = 8;

/**
 * V3.2-38, V4-22 — Les absents dont un présent peut parler : ses proches, les
 * notables de la ville et les personnages du wiki (choix de l'auteur,
 * 2026-12-05), sans le personnage joué.
 *
 * Coût (docs/QUOTAS.md) : quatre lectures en parallèle, puis les relations et
 * la graine, seulement quand la phrase demande où trouver quelqu'un.
 */
export async function absentsDontParler(
  supabase: TypedClient,
  params: { worldId: string; campaignId: string; scene: SceneState; presentIds: readonly string[]; playerEntityId: string }
): Promise<Absent[]> {
  const life = params.scene.life;
  if (!life?.cityId || life.locationId !== params.scene.locationId) return [];
  const [pages, personnes, partOf, liens] = await Promise.all([
    listNotablePagesForCity(supabase, params.worldId, life.cityId),
    listEntitiesByKinds(supabase, params.worldId, ["character", "npc"]),
    listPartOfRelationsForWorld(supabase, params.worldId),
    listPlaceLinksForWorld(supabase, params.worldId),
  ]);
  const wiki = personnes.filter((p) => p.id !== params.playerEntityId).map((p) => ({ id: p.id, name: p.name }));
  const deLaVille = absentsDeLaVille({
    notables: notablesOfCity(life.settlement, life.cityId).people,
    pages,
    presents: new Set(params.presentIds),
    wiki,
    wikiDeLaVille: rattachesALaVille(life.cityId, partOf, liens),
  });
  // V4-238 (choix de Gab, 25 décembre) : un présent peut parler de ses proches ; le premier témoignage sur l'un d'eux lui donne sa page.
  const presents = params.presentIds.flatMap((id) => {
    const nom = personnes.find((x) => x.id === id)?.name;
    return nom ? [{ id, nom }] : [];
  });
  const { proches } = await prochesDontParler(supabase, { worldId: params.worldId, campaignId: params.campaignId, cityId: life.cityId, settlement: life.settlement, day: params.scene.time.day, presents, pages });
  const famille = [...proches.entries()]
    .flatMap(([deQui, l]) => l.slice(0, PROCHES_PAR_PRESENT).map((k): Absent => ({ id: pages.get(k.id) ?? k.id, notableId: k.id, label: k.label, deQui })))
    .filter((a) => !params.presentIds.includes(a.id))
    .slice(0, PROCHES_MAX);
  const ids = new Set(famille.map((a) => a.id));
  return [...famille, ...deLaVille.filter((a) => !ids.has(a.id))].slice(0, ABSENTS_MAX);
}
