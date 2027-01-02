import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { zGeneratedWorldBlockData } from "@/src/core/schemas/blocks/generatedWorld";
import { zWorldPagesBlockData } from "@/src/core/schemas/blocks/mondeRange";
import { assemblerLeMonde } from "@/src/core/worldgen/rangementDuMonde";
import { zMapGeometryBlockData } from "@/src/core/schemas/blocks/mapGeometry";
import { WORLD_TIMELINE_KIND } from "@/src/core/timeline/worldTimeline";
import { retouchesDuMonde } from "@/src/core/schemas/blocks/mapEdits";
import { retoucherLaGeometrie, retoucherLeMonde } from "@/src/core/worldgen/retouches/monde";
import { retouchesDuBloc } from "@/src/server/services/carteDuMonde";
import { auGenreDeLHistoire } from "@/src/core/worldgen/cheminsDeLaCarte";
import { mapViewOf, type MapView } from "@/src/core/worldgen/mapView";
import { listBlocksByTypesForEntities } from "@/src/server/repos/blocks";
import { getCampaignById } from "@/src/server/repos/campaigns";
import { listEntitiesByKinds } from "@/src/server/repos/entities";
import { listDiscoveredEntityIds } from "@/src/server/services/discoveries";

type TypedClient = SupabaseClient<Database>;

/**
 * Autour d'une ville connue, le pays est connu jusque-là. Les cellules d'une
 * carte Azgaar font souvent une soixantaine de kilomètres (Anteau : 4 741
 * cellules pour 5 500 km de large) : 80 km donnent la cellule de la ville et
 * ses voisines.
 */
export const KNOWN_RADIUS_KM = 80;

export type WorldMapResult = { ok: true; view: MapView } | { ok: false; reason: "not_found" | "no_map" | "no_geometry" };

/**
 * V3.2-142 (ADR 0133) — la carte du monde telle que la connaît la personne
 * qui joue : les villes qu'elle a découvertes (`entity_discoveries`), le pays
 * à portée, et les États dont elle connaît la faction. Le filtre se fait ici,
 * avant l'envoi (règle absolue 5, `mapViewOf`).
 *
 * La géométrie et la carte sont des blocs réservés au MJ : la RLS ne les
 * rend qu'à qui a le droit de les lire (en solo, la personne qui joue est la
 * MJ de son monde). Une personne qui ne peut pas les lire n'a simplement pas
 * de carte (`no_map`), jamais une erreur. Un monde importé avant V3.2-141 n'a
 * pas de géométrie (`no_geometry`) : il faut réimporter la carte.
 *
 * Coût : cinq lectures (campagne ; frise et découvertes ensemble ; les deux
 * blocs ensemble), à l'ouverture de l'onglet Carte seulement (docs/QUOTAS.md).
 */
export async function loadKnownWorldMap(supabase: TypedClient, params: { campaignId: string; userId: string }): Promise<WorldMapResult> {
  const campaign = await getCampaignById(supabase, params.campaignId);
  if (!campaign) return { ok: false, reason: "not_found" };

  const [timelines, discovered] = await Promise.all([
    listEntitiesByKinds(supabase, campaign.world_id, [WORLD_TIMELINE_KIND]),
    listDiscoveredEntityIds(supabase, params.campaignId, params.userId),
  ]);
  const timeline = timelines[0];
  if (!timeline) return { ok: false, reason: "no_map" };

  // V4-285 : la carte et ses pages, sans la saison (le présent et l'instantané n'y servent pas), en une lecture.
  const blocs = await listBlocksByTypesForEntities(supabase, [timeline.id], ["generated_world", "world_pages", "map_geometry", "map_edits"]);
  const worldBlock = blocs.find((b) => b.block_type === "generated_world");
  const geometryBlock = blocs.find((b) => b.block_type === "map_geometry");
  if (!worldBlock) return { ok: false, reason: "no_map" };
  if (!geometryBlock) return { ok: false, reason: "no_geometry" };

  const pagesBlock = blocs.find((b) => b.block_type === "world_pages");
  const tire = assemblerLeMonde({ carte: zGeneratedWorldBlockData.parse(worldBlock.data), pages: pagesBlock ? zWorldPagesBlockData.parse(pagesBlock.data) : null, saison: null });
  // V5-14 : les retouches du MJ d'abord, puis le même filtre que toujours : ce qu'il a ajouté ne se voit que découvert.
  const edits = retouchesDuMonde(retouchesDuBloc(blocs.find((b) => b.block_type === "map_edits")));
  const { carte: generated, retirees } = retoucherLeMonde(tire, edits);
  const { geometrie: geometry } = retoucherLaGeometrie(auGenreDeLHistoire(zMapGeometryBlockData.parse(geometryBlock.data), tire.world), tire.world, edits);
  const siteIds = new Set(generated.places.filter((p) => discovered.has(p.entity.id)).map((p) => p.siteId));
  const stateIds = new Set(generated.factions.filter((f) => discovered.has(f.entity.id)).map((f) => f.stateId));

  const pages = new Map(generated.places.map((p) => [p.siteId, p.entity.id]));
  return { ok: true, view: mapViewOf(geometry, generated.world, { kind: "known", siteIds, stateIds, radiusKm: KNOWN_RADIUS_KM }, pages, retirees) };
}
