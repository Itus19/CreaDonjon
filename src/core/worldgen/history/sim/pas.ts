import { stateNeighbors, type AbstractWorld } from "../../world";
import { COUCHES, graineDeLAnnee, rngOf, type Couche } from "./couches";
import { initialState, overlaps, pairKey, reserve, type WorldSimState } from "./etat";
import type { HistoryEvent } from "../simulate";
import { importanceOf, type Cause, type SimEvent } from "./journal";
import { finishClimat, stepClimat } from "./climat";
import { finishRecoltes, stepRecoltes, travailRecoltes, type TravailRecoltes } from "./recoltes";
import { indexerMonde, type MondeSim } from "./monde";
import { planPolitique, stepPolitique, travailPolitique, type TravailPolitique } from "./politique";
import { calculerCommerce, finishEconomie, stepEconomie, travailEconomie, type TravailEconomie } from "./economie";
import { planPopulation, stepPopulation, travailPopulation, type TravailPopulation } from "./population";
import { travailMigrations } from "./migrations";
import { finishCatastrophes, stepCatastrophes, travailCatastrophes, type TravailCatastrophes } from "./catastrophes";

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
  /** Appelé à la fin de chaque année simulée ; pour les tests et l'aperçu. */
  onYear?: (state: WorldSimState, year: number) => void;
  /** V3.2-189 — si fourni, reçoit le temps passé dans chaque couche (ms) ; pour l'aperçu. */
  chrono?: Partial<Record<Couche, number>>;
}

export interface Simulation {
  startYear: number;
  /** Nombre d'années simulées. */
  stepped: number;
  state: WorldSimState;
  /** Tout ce qui s'est passé, dans l'ordre où le moteur l'a vécu, sans plafond. */
  journal: SimEvent[];
  /** Le monde indexé de la simulation (V3.2-190 : la richesse du présent s'y lit par ville). */
  monde: MondeSim;
}

interface Context {
  world: AbstractWorld;
  /** Paires d'États voisins, triées : l'ordre des tirages en dépend. */
  pairs: string[];
  /** V3.2-187 — le monde indexé (villes, régions, volcans, voisinages), calculé une fois. */
  monde: MondeSim;
  travail: TravailRecoltes;
  travailCatastrophes: TravailCatastrophes;
  travailPopulation: TravailPopulation;
  travailEconomie: TravailEconomie;
  travailPolitique: TravailPolitique;
  avecEconomie: boolean;
  avecRecoltes: boolean;
  emit: (event: HistoryEvent, cause?: Cause) => void;
}

type Step = (state: WorldSimState, year: number, ctx: Context) => void;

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

const climat: Step = (state, year, { world, monde, emit }) => stepClimat(state, year, rngOf(world.seed, "climat", year), monde, emit);

const recoltes: Step = (state, year, { world, monde, travail, travailEconomie, avecEconomie, emit }) => {
  // V3.2-190 : avec l'économie, la nourriture ne voyage que par les liens ouverts, au prorata de leur volume.
  if (avecEconomie) calculerCommerce(state, year, monde, travailEconomie);
  stepRecoltes(state, year, graineDeLAnnee(world.seed, "recoltes", year), monde, travail, emit, avecEconomie ? travailEconomie : undefined);
};

const economie: Step = (state, year, { monde, travailEconomie, avecRecoltes, emit }) => stepEconomie(state, year, monde, travailEconomie, emit, avecRecoltes);

const catastrophes: Step = (state, year, { world, monde, travailCatastrophes: travail, emit }) =>
  stepCatastrophes(state, year, rngOf(world.seed, "catastrophes", year), graineDeLAnnee(world.seed, "catastrophes", year), monde, travail, emit);

const population: Step = (state, year, { monde, travailPopulation: travail, emit }) => stepPopulation(state, year, monde, travail, emit);

const politique: Step = (state, year, { monde, travailPolitique: travail, emit }) => stepPolitique(state, year, monde, travail, emit);

const STEPS: Record<Couche, Step> = { climat, catastrophes, recoltes, population, economie, politique, regnes, guerres };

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
  const monde = indexerMonde(world);
  const plan = planPopulation(world, monde, years);
  const state = initialState(world, years, monde, plan, planPolitique(world, monde, years, plan));
  const journal: SimEvent[] = [];
  const neighbors = stateNeighbors(world);
  const ctx: Context = {
    world,
    monde,
    travail: travailRecoltes(monde),
    travailCatastrophes: travailCatastrophes(monde),
    travailPopulation: travailPopulation(world, state, monde, travailMigrations(monde, state.population.nbParts)),
    travailEconomie: travailEconomie(state, monde),
    travailPolitique: travailPolitique(state, monde),
    avecEconomie: actives.has("economie"),
    avecRecoltes: actives.has("recoltes"),
    pairs: [...new Set([...neighbors].flatMap(([a, set]) => [...set].map((b) => pairKey(a, b))))].sort(),
    emit: (event, cause) => {
      journal.push(cause === undefined ? { ...event, importance: importanceOf(event) } : { ...event, importance: importanceOf(event), cause });
    },
  };

  const startYear = state.startYear;
  for (let year = startYear; year < state.presentYear; year++) {
    ancres(year, ctx, startYear);
    const chrono = options.chrono;
    for (const couche of COUCHES) {
      if (!actives.has(couche)) continue;
      if (chrono === undefined) {
        STEPS[couche](state, year, ctx);
        continue;
      }
      const t = performance.now();
      STEPS[couche](state, year, ctx);
      chrono[couche] = (chrono[couche] ?? 0) + performance.now() - t;
    }
    state.year = year + 1;
    options.onYear?.(state, year);
  }
  if (actives.has("climat")) finishClimat(state, monde, ctx.emit);
  if (actives.has("catastrophes")) finishCatastrophes(state, monde, ctx.emit);
  if (actives.has("recoltes")) finishRecoltes(state, monde, ctx.emit);
  if (actives.has("economie")) finishEconomie(state, ctx.emit);
  return { startYear, stepped: state.presentYear - startYear, state, journal, monde };
}
