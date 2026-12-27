import type { WorldSimState } from "./etat";
import type { MondeSim } from "./monde";

/**
 * V4-41 (spec §18) — ce que la longévité des peuples d'une ville change à son
 * année. Les rythmes de chaque peuple sont dans le monde indexé ; ceux d'une
 * ville en sont la moyenne, au prorata de ses habitants. Un monde où tous
 * vivent une vie de référence ne calcule rien, et ses nombres ne changent pas.
 */
function moyenneDeLaVille(state: WorldSimState, i: number, rythmes: Float64Array): number {
  const { parts, nbParts } = state.population;
  let somme = 0;
  let total = 0;
  for (let k = 0; k < nbParts; k++) {
    somme += parts[i * nbParts + k] * rythmes[k];
    total += parts[i * nbParts + k];
  }
  return total > 0 ? somme / total : 1;
}

/** Le rythme des naissances de la ville `i` : 1 pour des vies de référence, moins pour des vies longues. */
export function naissancesDeLaVille(state: WorldSimState, monde: MondeSim, i: number): number {
  return monde.longevif ? moyenneDeLaVille(state, i, monde.naissances) : 1;
}

/** À quelle vitesse la ville `i` oublie, pardonne et change de mœurs ; 1 sans ville (−1). */
export function oubliDeLaVille(state: WorldSimState, monde: MondeSim, i: number): number {
  return monde.longevif && i >= 0 ? moyenneDeLaVille(state, i, monde.memoire) : 1;
}

/** La ville a grandi de `avant` à `apres` : ceux qui ont le plus d'enfants y pèsent plus. */
export function partagerLesNaissances(state: WorldSimState, monde: MondeSim, i: number, avant: number, apres: number, rythme: number): void {
  if (!monde.longevif || apres <= avant || avant <= 0 || rythme <= 0) return;
  const { parts, nbParts } = state.population;
  const croissance = apres / avant - 1;
  for (let k = 0; k < nbParts; k++) {
    const c = i * nbParts + k;
    if (parts[c] > 0) parts[c] = (parts[c] * (1 + (croissance * monde.naissances[k]) / rythme)) / (1 + croissance);
  }
}
