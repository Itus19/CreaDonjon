/**
 * V3.2-204 — la part remplie d'un curseur (`<input type="range">`), en
 * pourcentage, pour la piste qui se remplit d'ambre (`--rempli`, app/globals.css).
 * Les bornes absentes valent celles du navigateur (0 et 100).
 */
export function partRemplie(valeur: string, min: string, max: string): number {
  const v = Number(valeur);
  const bas = min === "" ? 0 : Number(min);
  const haut = max === "" ? 100 : Number(max);
  if (!Number.isFinite(v) || !Number.isFinite(bas) || !Number.isFinite(haut) || haut <= bas) return 0;
  return Math.min(100, Math.max(0, ((v - bas) / (haut - bas)) * 100));
}
