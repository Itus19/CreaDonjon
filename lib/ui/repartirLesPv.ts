/**
 * V4-197 (Châtiment d'exaltation, esquisse A) — le compteur par cible d'un total déjà tiré : ce qui reste à
 * répartir, et une part changée d'un pas sans passer sous 0 ni au-delà du total. Pur, testé.
 */
export function resteARepartir(total: number, parts: Readonly<Record<string, number>>): number {
  return total - Object.values(parts).reduce((t, n) => t + n, 0);
}

export function ajusterLaPart(parts: Readonly<Record<string, number>>, id: string, pas: number, total: number): Record<string, number> {
  const actuelle = parts[id] ?? 0;
  const reste = resteARepartir(total, parts);
  const nouvelle = Math.max(0, Math.min(actuelle + pas, actuelle + reste));
  return { ...parts, [id]: nouvelle };
}
