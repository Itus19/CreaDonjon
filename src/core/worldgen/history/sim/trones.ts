import type { WorldSimState } from "./etat";

/**
 * V4-44 (spec §22) — l'état des trônes dans la simulation, et ce que leur
 * trouble pèse sur la stabilité. À part de `successions.ts`, qui fait vivre
 * les règnes à partir de la politique et des guerres, pour que la politique
 * puisse le lire sans dépendre des successions.
 */

/** Le trône d'un État (rangs dans `succession.ts`) ; `null` tant que sa loi n'est pas tirée. */
export interface TroneSim {
  loi: number;
  eligibles: number;
  /** Une régence (0) ou une crise (1) : depuis quand, jusqu'à quand, et pour une crise sa raison (rang, −1 : aucune) ; `regne` : le numéro du règne qui venait de finir. */
  trouble: { genre: 0 | 1; depuis: number; jusqua: number; raison: number; regne: number } | null;
  /** Le dernier mariage avec une maison voisine : l'État et l'année. */
  mariage: { etat: number; annee: number } | null;
}
export interface SuccessionsSim {
  trones: (TroneSim | null)[];
}

const POIDS_DE_LA_CRISE = 0.3;
const POIDS_DE_LA_REGENCE = 0.06;

export function successionsInitiales(): SuccessionsSim {
  return { trones: [] };
}

/** Ce que le trouble du trône retire à la cible de stabilité (`politique.ts`). */
export function troubleDeLEtat(state: WorldSimState, e: number): number {
  const trouble = state.successions?.trones[e]?.trouble;
  return !trouble ? 0 : trouble.genre === 1 ? POIDS_DE_LA_CRISE : POIDS_DE_LA_REGENCE;
}
