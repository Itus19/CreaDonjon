import { NB_AXES, MORES_AXES } from "../../moeurs";
import { empriseDe, poigneDe, regimeDepuisRangs, type Regime } from "../../regimeAxes";
import { CLES_DE_TRACES, type CleDeTrace } from "../../reponses";
import { garnison } from "./coffres";
import type { WorldSimState } from "./etat";

/**
 * V4-338 (`specs/societes.md` §6.8) — ce que les autres couches lisent de
 * l'envers des lois : les interdits suivis, et là où l'on se tait. À part de
 * `envers.ts`, qui lit les contestations, pour que celles-ci et les violences
 * puissent le lire sans tourner en rond.
 */

/** Un interdit suivi dans une ville : sa clé (`cleDeLInterdit`), son degré de l'ombre, l'année où on l'a vu poser, celle de la dernière rafle (−1 : aucune). */
export type InterditSuivi = [cle: string, degre: number, depuis: number, rafleEn: number];
/** Une ville suivie : ses interdits, et ce que les trafics qui durent versent à sa garde, de 0 à 1. */
export interface VilleSuivie {
  ville: number;
  suivis: InterditSuivi[];
  poids: number;
}
/** Deux villes par État au plus : sa capitale, et celle qui cache le plus de gens. Suivre les autres coûtait de 30 à 80 % du pas annuel. */
export interface EnversSim {
  villes: VilleSuivie[];
}
export const enversInitial = (): EnversSim => ({ villes: [] });
export const villeSuivie = (state: WorldSimState, i: number): VilleSuivie | undefined => state.envers?.villes.find((v) => v.ville === i);

const LIBERTE = MORES_AXES.indexOf("freedom");

const RANG_DE_TRACE = Object.fromEntries(CLES_DE_TRACES.map((k, r) => [k, r])) as Record<CleDeTrace, number>;

export const aLaTrace = (state: WorldSimState, i: number, cle: CleDeTrace): boolean => state.reponses?.traces[i]!.some((x) => x[0] === RANG_DE_TRACE[cle]) === true;
export const regimeDe = (state: WorldSimState, e: number): Regime | null => {
  const axes = state.regimes?.axes[e];
  return axes ? regimeLu(axes) : null;
};

/** De −1 à 1, comme `villeDeLHistoire` la lit. */
export const empriseIci = (state: WorldSimState, i: number, e: number): number => (e < 0 ? 0 : 2 * poigneDe(state.moeurs?.villes[i * NB_AXES + LIBERTE] ?? 0, state.states[e]!.stabilite) - 1);

/**
 * Ici, on n'a aucune voie légale pour s'opposer, sous une emprise qui surveille
 * au moins, ou l'on cache déjà une résistance : un groupe lésé n'y montre qu'un
 * murmure (§6.8). Toujours faux au réglage « simple ».
 */
export function onSeTait(state: WorldSimState, i: number, e: number): boolean {
  if (state.envers === undefined) return false;
  // V4-341 (§7.6) : sous une garnison, on ne s'oppose pas tout haut.
  if (aLaTrace(state, i, "hidden_resistance") || garnison(state, i)) return true;
  const r = regimeDe(state, e);
  return r !== null && r.voice === "none" && r.popular_vote === "never" && empriseDe(empriseIci(state, i, e)) !== "lets_be";
}

/** Un régime change une fois par siècle et se lit chaque année : ses rangs sont remplacés, jamais retouchés, on garde donc la lecture. */
const DEJA_LUS = new WeakMap<number[], Regime>();
export function regimeLu(rangs: number[]): Regime {
  const lu = DEJA_LUS.get(rangs) ?? regimeDepuisRangs(rangs);
  DEJA_LUS.set(rangs, lu);
  return lu;
}

/** L'interdit suivi que vise une violence de la ville, ou `undefined` : au réglage simple, il n'y en a jamais. */
export const interditVise = (state: WorldSimState, i: number, cle: string): string | undefined => (villeSuivie(state, i)?.suivis.some((s) => s[0] === cle) ? cle : undefined);

