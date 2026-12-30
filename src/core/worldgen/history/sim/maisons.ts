import type { GenreDeCorps } from "../../corps";
import type { WorldSimState } from "./etat";

/**
 * V4-279 (`specs/societes.md` §3.5) — ce que les autres couches lisent des
 * corps : où ils ont une maison, et ce qu'elle y change. À part de `corps.ts`,
 * qui lit la moitié des couches : ici, on n'importe que l'état.
 */

/** Une maison de l'un de ces corps dans la ville `i` ? */
export function aUneMaison(state: WorldSimState, i: number, ...genres: readonly GenreDeCorps[]): boolean {
  const corps = state.diplomatie?.corps;
  if (corps === undefined) return false;
  for (const c of corps) if (genres.includes(c.genre) && c.maisons.includes(i)) return true;
  return false;
}

/** La part de la garde qui manque qu'une maison d'ordre ou de confrérie apporte sur la route. */
const GARDE_D_UNE_MAISON = 0.4;
export function gardeDesMaisons(state: WorldSimState, i: number, garde: number): number {
  return aUneMaison(state, i, "military_order", "brotherhood") ? garde + GARDE_D_UNE_MAISON * (1 - garde) : garde;
}

/** Un savoir s'use moins là où un cercle ou une université enseigne. */
const OUBLI_DANS_UNE_UNIVERSITE = 0.6;
export const oubliDesSavoirs = (state: WorldSimState, i: number): number => (aUneMaison(state, i, "circle", "university") ? OUBLI_DANS_UNE_UNIVERSITE : 1);

/** Une maison de guilde ou de banque de la ville `i` a une sœur chez l'État `e` : elle lui prête malgré la frontière. */
export function preteAuLoin(state: WorldSimState, i: number, e: number): "guild_league" | "bank" | null {
  let trouvee: "guild_league" | "bank" | null = null;
  for (const c of state.diplomatie?.corps ?? []) {
    if ((c.genre !== "guild_league" && c.genre !== "bank") || !c.maisons.includes(i) || !c.maisons.some((j) => state.politique.maitre[j] === e)) continue;
    if (c.genre === "bank") return "bank";
    trouvee = "guild_league";
  }
  return trouvee;
}

/** Une compagnie à charte arme les convois de l'État `e`. */
export const convoisArmes = (state: WorldSimState, e: number): boolean => state.diplomatie?.corps.some((c) => c.genre === "chartered_company" && c.etat === e) ?? false;

/** Ce qui reste de la chance d'une guerre quand une Église arbitre entre deux trônes de sa foi, ou que deux Églises se parlent en concile. */
const ARBITRAGE = 0.6;
export function arbitrageDesEglises(state: WorldSimState, a: number, b: number): number {
  const corps = state.diplomatie?.corps;
  const r = state.religions;
  if (corps === undefined || corps.length === 0 || r === undefined) return 1;
  const eglise = (e: number) => corps.find((c) => c.genre === "church" && c.foi >= 0 && c.foi === r.religionDEtat[e]);
  const [ea, eb] = [eglise(a), eglise(b)];
  if (!ea || !eb) return 1;
  return ea === eb || corps.some((c) => c.genre === "council_of_faiths" && c.maisons.some((i) => ea.maisons.includes(i)) && c.maisons.some((i) => eb.maisons.includes(i))) ? ARBITRAGE : 1;
}

/** Ce qu'une parole trahie coûte encore : trente ans. L'interdit, dix. */
const MARQUE = 30;
const INTERDIT = 10;
export const parjureDepuis = (state: WorldSimState, e: number, year: number): number | null => {
  const p = state.diplomatie?.parjures.find((x) => x[0] === e);
  return p !== undefined && year - p[1] < MARQUE ? year - p[1] : null;
};

const SACRE = 0.1;
/** Le sacre d'une Église porte le trône de sa foi ; son interdit, jeté sur un parjure, le fait plier. */
export function ceQueLEgliseFaitAuTrone(state: WorldSimState, e: number, capitale: number, year: number): number {
  const foi = state.religions?.religionDEtat[e] ?? -1;
  if (foi < 0 || !state.diplomatie?.corps.some((c) => c.genre === "church" && c.foi === foi && c.maisons.includes(capitale))) return 0;
  const parjure = parjureDepuis(state, e, year);
  return parjure !== null && parjure < INTERDIT ? -2 * SACRE : SACRE;
}
