import type { SeededRng } from "../../../dice/rng";
import type { Biome } from "../../biomes";
import { gauss } from "./couches";
import { precipitationOf } from "./climat";
import type { WorldSimState } from "./etat";
import type { HistoryEvent } from "../simulate";

/**
 * V3.2-187 (specs/histoire-du-monde.md §5.2) — La couche récoltes. Chaque
 * ville fondée récolte selon son biome et l'écart de l'année au climat qui lui
 * convient, mange une année de besoin, stocke le surplus. Une ville à court
 * est secourue par ses voisins reliés qui ont des surplus ; la famine vient
 * quand ni les réserves ni les voisins ne suffisent. Ce secours de voisinage
 * tient lieu de commerce jusqu'à la couche économie (V3.2-190).
 */

/** Les biomes que le froid frappe plus fort, et ceux que la sécheresse frappe plus fort. */
const COLD_SENSITIVE: ReadonlySet<Biome> = new Set(["taiga", "tundra", "glacier", "cold_desert"]);
const DRY_SENSITIVE: ReadonlySet<Biome> = new Set(["hot_desert", "savanna", "grassland"]);
/** Les greniers ne gardent pas plus d'une année et demie de besoin ; ils perdent un dixième par an. */
const MAX_STOCK = 1.5;
const STOCK_DECAY = 0.95;
/** Un voisin garde toujours ce stock pour lui, et donne au plus la moitié du reste. */
const NEIGHBOUR_KEEP = 0.3;
/** Un manque plus petit est une disette passagère, pas une famine. */
const FAMINE_THRESHOLD = 0.15;
/** Une éruption proche ne laisse que cette part de la récolte. */
const VOLCANIC_HARVEST = 0.4;

/** La récolte d'une année, en années de besoin (une année normale donne 1,2 : de quoi remplir les greniers), pour un biome, selon l'écart de température (°C) et de précipitations (fraction). */
export function harvestOf(biome: Biome, anomaly: { temp: number; prec: number }): number {
  const coldFactor = COLD_SENSITIVE.has(biome) ? 2 : 1;
  const dryFactor = DRY_SENSITIVE.has(biome) ? 1.5 : 1;
  const loss =
    Math.max(0, -anomaly.temp) * 0.1 * coldFactor +
    Math.max(0, anomaly.temp - 1) * 0.04 +
    Math.max(0, -anomaly.prec) * 1.2 * dryFactor +
    Math.max(0, anomaly.prec - 0.25) * 0.5;
  return Math.max(0.1, Math.min(1.3, 1.2 - loss));
}

export interface Famine {
  siteId: string;
  /** Le manque, en part d'une année de besoin (0 à 1). */
  severity: number;
}

/**
 * Le bilan de l'année, pur : les réserves s'usent, la récolte s'y ajoute,
 * on mange une année de besoin ; puis les villes à court, dans l'ordre de
 * leurs identifiants, reçoivent de leurs voisins reliés. Ce qui manque encore
 * est une famine si le manque dépasse le seuil.
 */
export function bilanAlimentaire(
  stocks: ReadonlyMap<string, number>,
  harvests: ReadonlyMap<string, number>,
  neighbours: ReadonlyMap<string, readonly string[]>,
): { stocks: Map<string, number>; famines: Famine[] } {
  const next = new Map<string, number>();
  for (const [id, harvest] of harvests) next.set(id, Math.min(MAX_STOCK, (stocks.get(id) ?? 0) * STOCK_DECAY + harvest - 1));
  const famines: Famine[] = [];
  for (const id of [...next.keys()].sort()) {
    let food = next.get(id) ?? 0;
    if (food >= 0) continue;
    for (const other of [...(neighbours.get(id) ?? [])].sort()) {
      const spare = (next.get(other) ?? 0) - NEIGHBOUR_KEEP;
      if (spare <= 0 || !next.has(other)) continue;
      const gift = Math.min(-food, spare * 0.5);
      next.set(other, (next.get(other) ?? 0) - gift);
      food += gift;
      if (food >= 0) break;
    }
    if (food < -FAMINE_THRESHOLD) famines.push({ siteId: id, severity: Math.min(1, -food) });
    next.set(id, Math.max(0, food));
  }
  return { stocks: next, famines };
}

export function stepRecoltes(
  state: WorldSimState,
  year: number,
  rng: SeededRng,
  neighbours: ReadonlyMap<string, readonly string[]>,
  emit: (event: HistoryEvent) => void,
): void {
  const c = state.climat;
  const founded = state.sites.filter((s) => s.founded);
  const harvests = new Map<string, number>();
  for (const site of founded) {
    const region = c.regions.get(site.regionId) ?? { prec: 0, drought: 0, temp: 0 };
    let harvest = harvestOf(site.biome, { temp: c.global + region.temp, prec: precipitationOf(region) }) + 0.05 * gauss(rng);
    if (c.volcanoHit.has(site.id)) harvest *= VOLCANIC_HARVEST;
    site.harvest = Math.max(0.05, harvest);
    harvests.set(site.id, site.harvest);
  }
  const stocks = new Map(founded.map((s) => [s.id, s.food]));
  const { stocks: next, famines } = bilanAlimentaire(stocks, harvests, neighbours);
  for (const site of founded) site.food = next.get(site.id) ?? site.food;

  // Une famine par région et par an, qui nomme ses villes.
  const byRegion = new Map<string, Famine[]>();
  const regionOf = new Map(founded.map((s) => [s.id, s.regionId]));
  for (const f of famines) {
    const region = regionOf.get(f.siteId) ?? f.siteId;
    byRegion.set(region, [...(byRegion.get(region) ?? []), f]);
  }
  for (const [regionId, list] of [...byRegion].sort(([a], [b]) => a.localeCompare(b))) {
    const severity = Math.round(Math.max(...list.map((f) => f.severity)) * 100) / 100;
    emit({ kind: "famine", year, regionId, siteIds: list.map((f) => f.siteId).sort(), severity });
  }
}
