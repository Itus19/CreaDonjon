import type { WorldSimState } from "./etat";

/**
 * V4-213 (specs/histoire-du-monde.md §13.1) — les mesures que plusieurs
 * couches lisent : une seule formule chacune, recalculée, jamais gardée.
 */

/** La misère d'une ville, de 0 à 1 : ce qui manque à sa richesse, et la moitié de plus pendant une famine. */
export function misere(state: WorldSimState, i: number): number {
  const manque = Math.min(1, Math.max(0, 1 - state.economie.richesse[i]));
  return state.recoltes.famineDebut[i] === null ? manque : Math.min(1, manque + 0.5);
}

/** Une ville sans maître n'a que sa milice. */
const GARDE_D_UNE_VILLE_LIBRE = 0.3;
/** Un trésor vide paie mal ses gardes. */
const GARDE_SANS_SOLDE = 0.6;

/** La garde que tient l'État `e` (−1 : aucun), de 0 à 1 : sa stabilité, moindre quand le trésor est vide. */
export function gardeDeLEtat(state: WorldSimState, e: number): number {
  if (e < 0) return GARDE_D_UNE_VILLE_LIBRE;
  const stabilite = Math.min(1, Math.max(0, state.states[e].stabilite));
  return state.economie.tresor[e] < 0 ? stabilite * GARDE_SANS_SOLDE : stabilite;
}
