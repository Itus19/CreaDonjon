import { stateNeighbors, type AbstractWorld } from "../../world";
import { COUCHES, rngOf, type Couche } from "./couches";
import { initialState, overlaps, pairKey, reserve, type WorldSimState } from "./etat";
import type { HistoryEvent } from "../simulate";
import { importanceOf, type Cause, type SimEvent } from "./journal";

/**
 * V3.2-186 (ADR 0137, spec §5) — Le pas annuel. Chaque année, les couches
 * passent dans l'ordre de `COUCHES`, chacune avec son propre générateur
 * (`rngOf`) ; les guerres imposées par la carte tombent à leur date, quelles
 * que soient les couches actives.
 *
 * Pur et déterministe : même monde, même durée, mêmes couches, même journal.
 */

/** Un règne dure de 5 à 40 ans. */
const REIGN_MIN = 5;
const REIGN_SPREAD = 36;
/** Chaque année, une paire d'États voisins en paix entre en guerre avec une chance sur 80 (réglage de la couche 1, revu par V3.2-191). */
const WAR_ODDS = 80;
/** Une guerre inventée dure de 1 à 8 ans. */
const WAR_SPREAD = 8;

export interface SimulationOptions {
  /** Durée simulée, de 10 à 2 000 ans. */
  years: number;
  /** Couches actives (toutes par défaut) ; pour les tests et l'aperçu. */
  couches?: readonly Couche[];
}

export interface Simulation {
  startYear: number;
  /** Nombre d'années simulées. */
  stepped: number;
  state: WorldSimState;
  /** Tout ce qui s'est passé, dans l'ordre où le moteur l'a vécu, sans plafond. */
  journal: SimEvent[];
}

interface Context {
  world: AbstractWorld;
  /** Paires d'États voisins, triées : l'ordre des tirages en dépend. */
  pairs: string[];
  emit: (event: HistoryEvent, cause?: Cause) => void;
}

type Step = (state: WorldSimState, year: number, ctx: Context) => void;

const fondations: Step = (state, year, { emit }) => {
  for (const s of state.states) {
    if (!s.founded && s.plannedYear === year) {
      s.founded = true;
      const capital = state.sites.find((site) => site.id === s.capitalSiteId);
      if (capital) capital.founded = true;
      emit({ kind: "founding", year, siteId: s.capitalSiteId, stateId: s.id, isStateFounding: true });
    }
  }
  for (const site of state.sites) {
    if (!site.founded && site.plannedYear === year) {
      site.founded = true;
      emit({ kind: "founding", year, siteId: site.id, stateId: site.stateId, isStateFounding: false });
    }
  }
};

const regnes: Step = (state, year, { world, emit }) => {
  const rng = rngOf(world.seed, "regnes", year);
  for (const s of state.states) {
    if (!s.founded) continue;
    if (s.reignEnd === year) {
      emit({ kind: "ruler_death", year, stateId: s.id, rulerOrdinal: s.reignOrdinal });
      s.reignOrdinal += 1;
      s.reignEnd = null;
    }
    if (s.reignEnd === null) s.reignEnd = year + REIGN_MIN + rng.nextInt(REIGN_SPREAD);
  }
};

const guerres: Step = (state, year, { world, pairs, emit }) => {
  const rng = rngOf(world.seed, "guerres", year);
  const founded = new Set(state.states.filter((s) => s.founded).map((s) => s.id));
  for (const key of pairs) {
    const [a, b] = key.split("|");
    if (!founded.has(a) || !founded.has(b)) continue;
    if (overlaps(state, key, year, year)) continue;
    if (rng.nextInt(WAR_ODDS) !== 0) continue;
    const endYear = year + rng.nextInt(WAR_SPREAD);
    const attackerFirst = rng.nextInt(2) === 0;
    if (endYear >= state.presentYear || overlaps(state, key, year, endYear)) continue;
    reserve(state, a, b, year, endYear);
    emit({
      kind: "war",
      year,
      endYear,
      attackers: [attackerFirst ? a : b],
      defenders: [attackerFirst ? b : a],
      name: null,
      imposed: false,
    }, { kind: "voisinage" });
  }
};

const STEPS: Record<Couche, Step> = { fondations, regnes, guerres };

/** Les guerres de la carte, à leur date : des faits imposés, hors des couches. */
function ancres(year: number, { world, emit }: Context, startYear: number): void {
  for (const war of world.anchors) {
    if (war.startYear !== year || war.startYear < startYear) continue;
    emit({ kind: "war", year, endYear: war.endYear, attackers: [...war.attackers], defenders: [...war.defenders], name: war.name, imposed: true });
  }
}

export function runSimulation(world: AbstractWorld, options: SimulationOptions): Simulation {
  const { years } = options;
  if (!Number.isInteger(years) || years < 10 || years > 2_000) {
    throw new RangeError("La durée simulée doit être un entier de 10 à 2 000 ans");
  }
  const actives = new Set(options.couches ?? COUCHES);
  const state = initialState(world, years);
  const journal: SimEvent[] = [];
  const neighbors = stateNeighbors(world);
  const ctx: Context = {
    world,
    pairs: [...new Set([...neighbors].flatMap(([a, set]) => [...set].map((b) => pairKey(a, b))))].sort(),
    emit: (event, cause) => {
      journal.push(cause === undefined ? { ...event, importance: importanceOf(event) } : { ...event, importance: importanceOf(event), cause });
    },
  };

  const startYear = state.startYear;
  for (let year = startYear; year < state.presentYear; year++) {
    ancres(year, ctx, startYear);
    for (const couche of COUCHES) if (actives.has(couche)) STEPS[couche](state, year, ctx);
    state.year = year + 1;
  }
  return { startYear, stepped: state.presentYear - startYear, state, journal };
}
