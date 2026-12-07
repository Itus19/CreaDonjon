import type { Biome } from "../../biomes";
import type { AbstractWorld } from "../../world";
import { rngOf } from "./couches";

/**
 * V3.2-186 (ADR 0137, spec §4) — L'état du monde simulé, que le pas annuel
 * fait avancer. Pour l'instant : ce que portent les fondations, les règnes et
 * les guerres. Les couches suivantes (V3.2-187 à 191) y ajoutent les
 * régions, les populations, les richesses, la stabilité.
 */

export interface SiteSim {
  id: string;
  stateId: string | null;
  /** Année de fondation prévue (plan des fondations). */
  plannedYear: number;
  founded: boolean;
  /** V3.2-187 — la région du climat : la province, sinon la ville elle-même. */
  regionId: string;
  biome: Biome;
  /** V3.2-187 — réserves de nourriture, en années de besoin (0 à 1,5). */
  food: number;
  /** V3.2-187 — la récolte de l'année, en années de besoin (1,2 pour une année normale). */
  harvest: number;
}

/** V3.2-187 — ce que le climat fait d'une région cette année. */
export interface RegionSim {
  id: string;
  /** Écart régional de température, en °C, qui s'ajoute à l'écart global. */
  temp: number;
  /** Écart de précipitations, en fraction de la normale (−0,4 : 40 % de pluie en moins). */
  prec: number;
  /** Années de sécheresse qui restent ; 0 : pas de sécheresse. */
  drought: number;
}

export interface ClimatSim {
  /** Composante lente de l'écart global de température (siècles froids, siècles doux), en °C. */
  slow: number;
  /** Refroidissement volcanique en cours, en °C (négatif), qui s'efface en un à trois ans. */
  volcanic: number;
  /** L'écart global de l'année : lent plus volcanique. */
  global: number;
  /** Début de l'âge froid en cours, ou `null`. */
  coldEraStart: number | null;
  regions: Map<string, RegionSim>;
  /** Villes dont les récoltes souffrent encore d'une éruption, et pour combien d'années. */
  volcanoHit: Map<string, number>;
  /** L'écart global de chaque année simulée, dans l'ordre. */
  series: number[];
}

export interface StateSim {
  id: string;
  capitalSiteId: string;
  plannedYear: number;
  founded: boolean;
  /** Numéro du règne en cours (1 pour le premier). */
  reignOrdinal: number;
  /** Année où le règne en cours finit ; `null` tant qu'elle n'est pas tirée. */
  reignEnd: number | null;
}

export interface WorldSimState {
  /** La prochaine année à simuler ; égale au présent à la fin. */
  year: number;
  startYear: number;
  presentYear: number;
  sites: SiteSim[];
  states: StateSim[];
  /** Périodes de guerre par paire d'États (clé `a|b`, a < b), bornes incluses. */
  busy: Map<string, Array<[number, number]>>;
  climat: ClimatSim;
}

/** Les capitales naissent dans les premiers 15 % de la période. */
const CAPITAL_WINDOW = 0.15;

export function pairKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

export function reserve(state: WorldSimState, a: string, b: string, from: number, to: number): void {
  const key = pairKey(a, b);
  state.busy.set(key, [...(state.busy.get(key) ?? []), [from, to]]);
}

export function overlaps(state: WorldSimState, key: string, from: number, to: number): boolean {
  return (state.busy.get(key) ?? []).some(([f, t]) => from <= t && to >= f);
}

/**
 * L'état de départ, avec le plan des fondations : chaque État naît avec sa
 * capitale tôt, avant sa première guerre imposée ; les autres villes après
 * leur capitale, les plus peuplées d'abord, toutes avant le présent. Les
 * colons de V3.2-189 remplaceront ce plan.
 */
export function initialState(world: AbstractWorld, years: number): WorldSimState {
  const presentYear = world.presentYear;
  const startYear = presentYear - years;
  const rng = rngOf(world.seed, "fondations", "plan");
  const imposed = world.anchors.filter((a) => a.startYear >= startYear);

  const states: StateSim[] = world.states.map((s) => {
    let year = startYear + rng.nextInt(Math.max(1, Math.floor(years * CAPITAL_WINDOW)));
    for (const war of imposed) {
      if (war.attackers.includes(s.id) || war.defenders.includes(s.id)) year = Math.min(year, war.startYear - 1);
    }
    return { id: s.id, capitalSiteId: s.capitalSiteId, plannedYear: Math.max(startYear, year), founded: false, reignOrdinal: 1, reignEnd: null };
  });
  const stateYear = new Map(states.map((s) => [s.id, s.plannedYear]));
  const capitals = new Map(states.map((s) => [s.capitalSiteId, s.plannedYear]));

  const others = world.sites
    .filter((s) => !capitals.has(s.id))
    .sort((a, b) => b.settlement.population - a.settlement.population || a.id.localeCompare(b.id));
  const planned = new Map<string, number>();
  others.forEach((site, rank) => {
    const earliest = site.stateId === null ? startYear : (stateYear.get(site.stateId) ?? startYear) + 1;
    const latest = presentYear - 1;
    const span = Math.max(0, latest - earliest);
    const base = earliest + Math.floor((span * 0.8 * rank) / Math.max(1, others.length));
    const year = Math.min(latest, base + rng.nextInt(Math.floor(span * 0.2) + 1));
    planned.set(site.id, Math.max(earliest, year));
  });

  const state: WorldSimState = {
    year: startYear,
    startYear,
    presentYear,
    states,
    sites: world.sites.map((s) => ({
      id: s.id,
      stateId: s.stateId,
      plannedYear: capitals.get(s.id) ?? planned.get(s.id) ?? startYear,
      founded: false,
      regionId: s.regionId ?? s.id,
      biome: s.settlement.biome,
      food: 0.5,
      harvest: 1,
    })),
    busy: new Map(),
    climat: {
      slow: 0,
      volcanic: 0,
      global: 0,
      coldEraStart: null,
      regions: new Map([...new Set(world.sites.map((s) => s.regionId ?? s.id))].sort().map((id) => [id, { id, temp: 0, prec: 0, drought: 0 }])),
      volcanoHit: new Map(),
      series: [],
    },
  };
  for (const war of imposed) {
    for (const a of war.attackers) for (const d of war.defenders) reserve(state, a, d, war.startYear, war.endYear ?? presentYear);
  }
  return state;
}
