import type { WorldSimState } from "./etat";

/**
 * specs/histoire-du-monde.md §13.1 — les mesures que plusieurs couches lisent :
 * une seule formule chacune, recalculée de l'état, jamais gardée (règle 16).
 */

/** Ce qu'une famine en cours ajoute à la misère. */
const MISERE_DE_LA_FAMINE = 0.5;

/** La misère de la ville `i`, de 0 à 1 : ce qui lui manque pour être une ville normale, et la faim. */
export function misere(state: WorldSimState, i: number): number {
  const pauvrete = Math.max(0, 1 - state.economie.richesse[i]);
  return Math.min(1, pauvrete + (state.recoltes.famineDebut[i] !== null ? MISERE_DE_LA_FAMINE : 0));
}
