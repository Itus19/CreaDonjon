import { paieLePoste } from "./coffres";
import type { WorldSimState } from "./etat";
import { gardeDesMaisons } from "./maisons";

/**
 * V4-214 (spec §13.1) — La misère et la garde, relues du seul état : à part de
 * `mesures.ts`, qui lit aussi le commerce, pour que les couches dont le commerce
 * dépend puissent les lire.
 */

const borner = (x: number) => Math.min(1, Math.max(0, x));

const POIDS_DE_LA_FAMINE = 0.5;
/** La garde d'une ville sans État, et ce qu'il en reste quand l'État ne paie plus ses soldats. */
const GARDE_VILLE_LIBRE = 0.3;
const GARDE_SANS_SOLDE = 0.6;

/** La misère d'une ville, de 0 à 1 : ce qui lui manque pour vivre, plus la famine. */
export function misere(state: WorldSimState, i: number): number {
  return borner(borner(1 - state.economie.richesse[i]) + (state.recoltes.famineDebut[i] !== null ? POIDS_DE_LA_FAMINE : 0));
}

/** La garde que tient l'État `e` (−1 : aucun), de 0 à 1 : sa stabilité, moindre quand un trésor vide paie mal ses soldats, ou quand il a choisi de payer autre chose (V4-341). */
export function gardeDeLEtat(state: WorldSimState, e: number): number {
  if (e < 0) return GARDE_VILLE_LIBRE;
  return borner(state.states[e].stabilite) * ((paieLePoste(state, e, "guard") ?? state.economie.tresor[e] >= 0) ? 1 : GARDE_SANS_SOLDE);
}

/** La garde d'une ville : celle de son État maître. */
export const garde = (state: WorldSimState, i: number): number => gardeDeLEtat(state, state.politique.maitre[i]);

/** V4-341 — des routes tenues : ce qu'un État qui paie ses ponts et ses relais ajoute à la garde de ses liens. */
const ROUTES_TENUES = 0.1;
const tenue = (state: WorldSimState, i: number): number => (paieLePoste(state, state.politique.maitre[i], "roads") ? ROUTES_TENUES : 0);

/** La garde d'un lien : la moyenne de ses deux bouts, où la maison d'un ordre ou d'une confrérie compte (V4-279). */
export function gardeDuLien(state: WorldSimState, i: number, j: number): number {
  const g = (gardeDesMaisons(state, i, garde(state, i)) + gardeDesMaisons(state, j, garde(state, j))) / 2;
  return state.finances === undefined ? g : borner(g + (tenue(state, i) + tenue(state, j)) / 2);
}
