import { deriveSeed } from "../worldgen/seed";
import { chooseIntrigue, type CastPool } from "./casting";
import { INTRIGUE_TEMPLATES } from "./gabarits";
import { advanceIntrigue, effectsSoFar, startIntrigue, type IntrigueEvent, type IntrigueState } from "./progress";
import { canGerminate, destinyCastOptions, intrigueTarget, type Destiny, type IntrigueDensity } from "./settings";
import { PERSON_STATES, type IntrigueTemplate } from "./template";

/**
 * V3.2-109, étape 2 — Le rattrapage hebdomadaire des intrigues d'une ville
 * (specs/intrigues.md §5).
 *
 * Le serveur l'appelle quand le temps de la partie franchit une semaine, ou
 * quand le personnage arrive dans une ville. Semaine après semaine : les
 * intrigues de la ville avancent, puis une nouvelle peut germer si la ville
 * en a moins que sa cible (densité × taille × régime). Le rattrapage est
 * BORNÉ : au-delà de `MAX_CATCH_UP_WEEKS`, les semaines plus anciennes sont
 * sautées (une ville quittée un an n'invente pas cinquante intrigues).
 *
 * Les villes lointaines n'avancent pas tant que personne n'y va : le
 * rattrapage se fait à l'arrivée (spec vie-du-monde §8).
 *
 * Module PUR, à graine fixe : deux rattrapages identiques donnent les mêmes
 * intrigues.
 */

export { effectsSoFar };

export type PersonState = (typeof PERSON_STATES)[number];

/** Au plus six mois d'histoire rattrapée d'un coup. */
export const MAX_CATCH_UP_WEEKS = 26;
/** À la première visite, la ville a déjà vécu quelques semaines : on arrive au milieu de quelque chose. */
export const FIRST_VISIT_WEEKS = 8;

/** Ceux qui ne peuvent plus agir. Une personne ruinée agit encore. */
const OUT_OF_PLAY: ReadonlySet<PersonState> = new Set(["dead", "missing", "imprisoned", "fled"]);

export interface CityCatchUpInput {
  /** La ville et ses gens (`pool.siteId`, `pool.regime`). */
  pool: CastPool;
  population: number;
  /** Toutes les intrigues connues du monde : celles de la ville avancent, les autres comptent pour les instigateurs occupés. */
  intrigues: readonly IntrigueState[];
  density: IntrigueDensity;
  destiny: Destiny;
  gameSeed: number;
  /** La dernière semaine déjà rattrapée pour cette ville ; `null` à la première visite. */
  lastWeek: number | null;
  toWeek: number;
  /** Les états connus par ailleurs (une mort écrite sur la fiche, par exemple). */
  outOfPlay?: Readonly<Record<string, PersonState>>;
  templates?: readonly IntrigueTemplate[];
}

export interface CityCatchUp {
  /** Les intrigues changées (`index` dans l'entrée) ou nées (`index: null`), avec ce qui s'est passé. */
  changed: { index: number | null; state: IntrigueState; events: IntrigueEvent[] }[];
  lastWeek: number;
  weeksSimulated: number;
}

const templateOf = (templates: readonly IntrigueTemplate[], key: string) => templates.find((t) => t.key === key) ?? null;

/** L'état de chaque personne touchée par une intrigue, relu des intrigues elles-mêmes. */
export function personStatesOf(intrigues: readonly IntrigueState[], templates: readonly IntrigueTemplate[] = INTRIGUE_TEMPLATES): Record<string, PersonState> {
  const out: Record<string, PersonState> = {};
  const ordered = [...intrigues].sort((a, b) => a.startedWeek - b.startedWeek);
  for (const state of ordered) {
    const template = templateOf(templates, state.templateKey);
    if (!template) continue;
    for (const e of effectsSoFar(state, template)) if (e.kind === "state") out[e.person] = e.state;
  }
  return out;
}

const outOfPlayOnly = (states: Record<string, PersonState>): Record<string, PersonState> =>
  Object.fromEntries(Object.entries(states).filter(([, s]) => OUT_OF_PLAY.has(s)));

export function catchUpCity(input: CityCatchUpInput): CityCatchUp {
  const templates = input.templates ?? INTRIGUE_TEMPLATES;
  const siteId = input.pool.siteId;
  const last = input.lastWeek ?? input.toWeek - FIRST_VISIT_WEEKS;
  const from = Math.max(last, input.toWeek - MAX_CATCH_UP_WEEKS);
  const weeksSimulated = Math.max(0, input.toWeek - from);

  // Toutes les intrigues, mutables le temps du rattrapage ; `index: null` pour les nouvelles.
  const all: { index: number | null; state: IntrigueState; events: IntrigueEvent[] }[] = input.intrigues.map((state, index) => ({ index, state, events: [] }));
  const states = { ...personStatesOf(input.intrigues, templates), ...(input.outOfPlay ?? {}) };
  const target = intrigueTarget(input.density, input.population, input.pool.regime);
  const castOptions = destinyCastOptions(input.destiny);

  for (let week = from + 1; week <= input.toWeek; week++) {
    // 1. Les intrigues de la ville avancent.
    for (const item of all) {
      if (item.state.siteId !== siteId || item.state.status !== "active") continue;
      const template = templateOf(templates, item.state.templateKey);
      if (!template) continue;
      const step = advanceIntrigue(item.state, template, { personStates: outOfPlayOnly(states) }, week);
      if (step.events.length === 0) continue;
      item.state = step.state;
      item.events.push(...step.events);
      for (const ev of step.events) for (const e of ev.effects) if (e.kind === "state") states[e.person] = e.state;
    }

    // 2. Une intrigue peut germer. Pas sur une semaine déjà passée au crible :
    // une intrigue de la ville née à cette semaine ou après prouve que la
    // germination y a déjà eu lieu (un tour annulé rend l'horloge, pas les intrigues).
    const ofCity = all.filter((i) => i.state.siteId === siteId);
    if (ofCity.some((i) => i.state.startedWeek >= week)) continue;
    const active = ofCity.filter((i) => i.state.status === "active").length;
    const lastEnd = ofCity.reduce<number | null>((m, i) => (i.state.endedWeek === null ? m : Math.max(m ?? -Infinity, i.state.endedWeek)), null);
    if (!canGerminate(input.density, active, target, lastEnd === null ? null : week - lastEnd)) continue;
    // Le premier rôle d'un gabarit est toujours l'instigateur (schéma de V3.2-108).
    const busyInstigators = new Set(
      all
        .filter((i) => i.state.status === "active")
        .map((i) => {
          const key = templateOf(templates, i.state.templateKey)?.roles[0]?.key;
          return key ? i.state.roles[key] : null;
        })
        .filter((id): id is string => typeof id === "string"),
    );
    const outOfPlay = outOfPlayOnly(states);
    const pool: CastPool = { ...input.pool, people: input.pool.people.filter((p) => !outOfPlay[p.id]) };
    const casting = chooseIntrigue(templates, pool, deriveSeed(input.gameSeed, "germe", siteId, week), { ...castOptions, busyInstigators });
    if (!casting) continue;
    const template = templateOf(templates, casting.templateKey)!;
    const born = startIntrigue(casting, template, week);
    all.push({ index: null, state: born.state, events: born.events });
  }

  return { changed: all.filter((i) => i.events.length > 0), lastWeek: Math.max(input.toWeek, last), weeksSimulated };
}
