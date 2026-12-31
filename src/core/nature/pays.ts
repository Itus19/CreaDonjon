import type { TronconDeVoyage } from "../voyage/etat";
import { climatDeLEtape, etapeDuTroncon } from "../voyage/etapes";
import type { TravelTerrain } from "../voyage/terrain";
import { climatDeLaPartie, climateOf, DEFAULT_WORLD_CLIMATE, type Climate } from "../weather/climate";
import { BIOMES, type Biome } from "../worldgen/biomes";
import { natureDuPresent, terreDuPresent } from "../worldgen/history/present";
import type { HistorySummary } from "../schemas/blocks/historySummary";
import type { WorldSite } from "../worldgen/world";
import { reliefDuTerrain } from "./recolte";
import { contreeDuSite, type Contree } from "./reserve";

/**
 * V4-78 — la contrée sous les pieds, en route : le pays de la ville la plus
 * proche sur le tronçon, au relief du tronçon et, depuis V5-9, au climat de
 * l'endroit. Partagée par la récolte, la
 * traque et les bêtes de la route, pour que les trois lisent la même réserve.
 */

/** La ville dont dépend l'endroit, d'après les km faits. */
export function siteDuTroncon(t: Pick<TronconDeVoyage, "from" | "to" | "km">, kmFaits: number): string {
  return kmFaits < t.km / 2 ? t.from : t.to;
}

/** Sans carte du monde : le pays que dit déjà le ciel du lieu. */
export function contreeDuCiel(id: string, ciel: { biome?: string | null; climate: Climate; seed: number }, relief: Contree["relief"]): Contree {
  return { id, biome: BIOMES.find((b) => b === ciel.biome) ?? DEFAULT_WORLD_CLIMATE.biome, relief, population: 0, climat: ciel.climate, graineMeteo: ciel.seed, perteDeLAnnee: 0 };
}

/** Le relief d'un tronçon : celui que dit son terrain, et la rivière de la ville proche. */
export function reliefDuTroncon(terrain: TravelTerrain, site: Pick<WorldSite, "river"> | undefined): Contree["relief"] {
  const r = reliefDuTerrain(terrain);
  return [...(r ? [r] : []), ...(site?.river ? (["river"] as const) : [])];
}

/** La contrée d'un tronçon de terre ; `null` en mer, ou sur un très vieux voyage sans carte ni ciel. */
export function contreeDuTroncon(sites: readonly WorldSite[], t: TronconDeVoyage, kmFaits: number, graineDePartie: number, histoire?: HistorySummary): Contree | null {
  if (t.kind === "sea" || !t.terrain) return null;
  const id = siteDuTroncon(t, kmFaits);
  const site = sites.find((s) => s.id === id);
  const relief = reliefDuTroncon(t.terrain, site);
  // V5-9 : le climat de l'endroit exact, quand la carte le dit ; la réserve reste celle de la contrée de la ville.
  const etape = etapeDuTroncon(t, kmFaits);
  const climatIci = (biome: Biome, ville: Record<string, unknown> | undefined) => (etape ? climateOf({ biome, climate: climatDeLEtape(etape, ville) }, DEFAULT_WORLD_CLIMATE) : undefined);
  if (site) return contreeDuSite(site, { graineDePartie, climat: climatIci(site.settlement.biome, site.settlement.climate), relief, histoire: natureDuPresent(histoire, site.id), terre: terreDuPresent(histoire, site.id) });
  const ciel = id === t.from ? t.ciel?.from : t.ciel?.to;
  const biome: Biome | undefined = BIOMES.find((b) => b === ciel?.biome);
  if (!ciel || !biome) return null;
  return contreeDuCiel(id, { biome, seed: ciel.seed, climate: climatDeLaPartie(climatIci(biome, ciel.climate) ?? climateOf({ biome, ...(ciel.climate ? { climate: ciel.climate } : {}) }, DEFAULT_WORLD_CLIMATE), graineDePartie) }, relief);
}
