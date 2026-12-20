/**
 * V4-118 (H4, esquisse table A) — les pas « − / + » d'une réserve de dégâts
 * sous la rangée, en fonctions pures. Le serveur revérifie tout à
 * « Infliger » (`partsPermises`) : ici, on ne fait que garder les parts dans
 * le permis pour griser un bouton.
 */

export interface PartsDeReserve {
  total: number;
  plafond: number | null;
  /** Les parts, par identifiant de ligne du combat, dans l'ordre des cibles. */
  parts: Readonly<Record<string, number>>;
}

export function resteARepartir(r: PartsDeReserve): number {
  return r.total - Object.values(r.parts).reduce((s, n) => s + n, 0);
}

export function peutAjouter(r: PartsDeReserve, cible: string): boolean {
  return resteARepartir(r) > 0 && (r.plafond === null || (r.parts[cible] ?? 0) < r.plafond);
}

export function peutRetirer(r: PartsDeReserve, cible: string): boolean {
  return (r.parts[cible] ?? 0) > 0;
}

/** Un pas de +1 ou de −1 sur une cible, s'il est permis ; sinon les parts telles quelles. */
export function pas(r: PartsDeReserve, cible: string, sens: 1 | -1): Record<string, number> {
  const permis = sens === 1 ? peutAjouter(r, cible) : peutRetirer(r, cible);
  return permis ? { ...r.parts, [cible]: (r.parts[cible] ?? 0) + sens } : { ...r.parts };
}

/** « À parts égales » : le reste de la division aux premières cibles, chacune sous le plafond. */
export function aPartsEgales(r: PartsDeReserve, ordre: readonly string[]): Record<string, number> {
  const n = ordre.length;
  if (n === 0) return {};
  return Object.fromEntries(ordre.map((c, i) => [c, Math.min(r.plafond ?? Infinity, Math.floor(r.total / n) + (i < r.total % n ? 1 : 0))]));
}
