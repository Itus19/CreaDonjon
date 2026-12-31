import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { listBlocksByTypesForEntities } from "@/src/server/repos/blocks";
import { listPartOfRelationsForWorld } from "@/src/server/repos/relations";
import { getCalendar } from "@/src/server/services/worlds";
import { climatDeLaPartie, climateOf, DEFAULT_WORLD_CLIMATE } from "@/src/core/weather/climate";
import { zRoomsBlockData, type RoomsBlockData } from "@/src/core/schemas/blocks/rooms";
import { zPriceListBlockData } from "@/src/core/schemas/blocks/priceList";
import { zSettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { deriveSeed } from "@/src/core/worldgen/seed";
import { seedForGame } from "@/src/core/worldgen/gameSeed";
import { readGameSeed } from "@/src/server/services/tableSettings";
import type { WeatherContext } from "@/src/core/weather/sceneWeather";
import type { Biome } from "@/src/core/worldgen/biomes";
import { zSettlementClimate } from "@/src/core/weather/climate";
import { cielDeLaRoute } from "@/src/core/voyage/route";
import { cielIci, type CielAppele } from "@/src/core/weather/cielAppele";
import type { Voyage } from "@/src/core/voyage/etat";

type TypedClient = SupabaseClient<Database>;

/**
 * ME-5 (specs/meteo.md §3, §6) — ce qu'il faut pour calculer la météo d'une
 * scène, lu une fois : le calendrier du monde, et les blocs `settlement`,
 * `rooms`, `price_list` du lieu et de sa ville (`part_of`). Deux lectures
 * en parallèle (trois sans les arêtes déjà connues de l'appelant) ; la
 * météo elle-même se recalcule ensuite sans relire (`weatherForScene`).
 *
 * Toujours le monde de la partie : son calendrier, ses villes, sa graine
 * (§2.6). Sans bloc `settlement`, le climat par défaut et une graine tirée
 * de l'identifiant du monde et de la ville. La graine du monde de la partie
 * (V3.2-90) s'y mêle : deux parties sur le même monde n'ont pas le même ciel.
 * Une lecture de plus, en parallèle des deux autres.
 *
 * Pas de filtrage de visibilité ici, et c'est voulu : rien de ces blocs ne
 * part vers le client ou le modèle, seulement la météo calculée et
 * l'exposition de la pièce où se trouve déjà le personnage (règle 5).
 */
export async function loadWeatherContext(
  supabase: TypedClient,
  params: {
    worldId: string;
    campaignId: string;
    locationId: string;
    partOfEdges?: { source_entity_id: string; target_entity_id: string }[];
    /** V3.2-228 — sur la route, le ciel de la ville la plus proche (gardé dans le voyage, aucune lecture de plus). */
    voyage?: Voyage;
    /** V5-40 — le ciel qu'un sort a posé (`scene.ciel`) ; lu ici pour savoir s'il tombe sur ce lieu. */
    ciel?: CielAppele | undefined;
  }
): Promise<WeatherContext> {
  const edges = params.partOfEdges ?? (await listPartOfRelationsForWorld(supabase, params.worldId));
  const cityId = edges.find((e) => e.source_entity_id === params.locationId)?.target_entity_id ?? null;
  const ids = cityId ? [params.locationId, cityId] : [params.locationId];
  const [calendar, blocks, gameSeed] = await Promise.all([
    getCalendar(supabase, params.worldId),
    listBlocksByTypesForEntities(supabase, ids, ["settlement", "rooms", "price_list"]),
    readGameSeed(supabase, params.campaignId),
  ]);

  const settlementOf = (entityId: string) => {
    for (const b of blocks) {
      if (b.entity_id !== entityId || b.block_type !== "settlement") continue;
      const parsed = zSettlementBlockData.safeParse(b.data);
      if (parsed.success) return parsed.data;
      console.error("Bloc settlement illisible, ignoré pour la météo", b.id, parsed.error.issues);
    }
    return null;
  };
  // Le lieu lui-même s'il est une ville, sinon sa ville.
  const settlement = settlementOf(params.locationId) ?? (cityId ? settlementOf(cityId) : null);

  const roomBlocks: RoomsBlockData[] = [];
  for (const b of blocks) {
    if (b.entity_id !== params.locationId || b.block_type !== "rooms") continue;
    const parsed = zRoomsBlockData.safeParse(b.data);
    if (parsed.success) roomBlocks.push(parsed.data);
    else console.error("Bloc rooms illisible, ignoré pour la météo", b.id, parsed.error.issues);
  }

  const offres = blocks.flatMap((b) => (b.entity_id === params.locationId && b.block_type === "price_list" ? (zPriceListBlockData.safeParse(b.data).data?.offers ?? []) : []));

  // V5-40 : un ciel appelé ici, dans cette ville ou dans un de ses lieux.
  const parents = new Map(edges.map((e) => [e.source_entity_id, e.target_entity_id]));
  const appele = params.ciel && !params.voyage && cielIci(params.ciel, params.locationId, (id) => parents.get(id) ?? null, (id) => settlementOf(id) !== null) ? { ciel: params.ciel } : {};

  const ciel = params.voyage ? cielDeLaRoute(params.voyage) : null;
  if (ciel) {
    const climate = zSettlementClimate.safeParse(ciel.climate ?? {});
    return {
      climate: climatDeLaPartie(climateOf({ biome: ciel.biome as Biome, ...(climate.success ? { climate: climate.data } : {}) }, DEFAULT_WORLD_CLIMATE), gameSeed),
      // La graine de la ville : en approchant, on marche sous le même ciel que celui qu'on y trouvera.
      seed: deriveSeed(seedForGame(gameSeed, ciel.seed), "meteo"),
      calendar,
      roomBlocks,
      // V4-214 : au relais, on est à l'abri d'une auberge.
      buildingHint: params.voyage?.relais?.entityId === params.locationId,
      elevationM: climate.success ? (climate.data.elevation_m ?? null) : null,
      biome: ciel.biome,
      offres,
    };
  }

  return {
    climate: climatDeLaPartie(climateOf(settlement, DEFAULT_WORLD_CLIMATE), gameSeed),
    seed: settlement ? deriveSeed(seedForGame(gameSeed, settlement.seed), "meteo") : deriveSeed(gameSeed, "meteo", params.worldId, cityId ?? params.locationId),
    calendar,
    roomBlocks,
    buildingHint: blocks.some((b) => b.entity_id === params.locationId && b.block_type === "price_list" && (b.data as { shop?: unknown } | null)?.shop !== "market"),
    elevationM: settlement?.climate?.elevation_m ?? null,
    biome: settlement?.biome ?? null,
    offres,
    ...appele,
  };
}
