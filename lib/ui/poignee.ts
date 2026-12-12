/**
 * V4-158 — la poignée à glisser entre deux zones empilées (le plan et la zone
 * à onglets de l'écran de bataille ; le téléphone des joueuses s'en servira,
 * V4-163). Pur : la position est une fraction de la hauteur occupée par la
 * zone du haut, toujours bornée pour qu'aucune des deux ne disparaisse.
 */

export const PAS_CLAVIER = 0.05;

export function borner(valeur: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, valeur));
}

/** La fraction de la hauteur du conteneur que le pointeur désigne, bornée. */
export function fractionDepuisPointeur(p: { y: number; haut: number; hauteur: number }, min: number, max: number): number {
  if (p.hauteur <= 0) return min;
  return borner((p.y - p.haut) / p.hauteur, min, max);
}

/** La position retenue sur l'appareil (texte du stockage local) ; absente ou illisible : la valeur par défaut. */
export function lirePosition(brut: string | null, parDefaut: number, min: number, max: number): number {
  if (brut === null) return borner(parDefaut, min, max);
  const n = Number(brut);
  return Number.isFinite(n) ? borner(n, min, max) : borner(parDefaut, min, max);
}

/** La nouvelle fraction après une touche, ou `null` si la touche ne sert pas à la poignée. */
export function pasDeClavier(fraction: number, touche: string, min: number, max: number): number | null {
  if (touche === "ArrowUp") return borner(fraction - PAS_CLAVIER, min, max);
  if (touche === "ArrowDown") return borner(fraction + PAS_CLAVIER, min, max);
  if (touche === "Home") return min;
  if (touche === "End") return max;
  return null;
}
