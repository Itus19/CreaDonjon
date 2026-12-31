/**
 * V6-19 — la ligne de repli d'un monstre écrivait la CA du SRD telle quelle
 * (`[{"type":"natural","value":19}]`). L'import lit ici la seule valeur.
 */

/** La valeur d'une classe d'armure du SRD : un nombre, ou la première entrée de la liste. */
export function valeurDeClasseDArmure(ac: unknown): string {
  const valeur = Array.isArray(ac) ? (ac[0] as { value?: unknown } | undefined)?.value : ac;
  return typeof valeur === "number" ? String(valeur) : "?";
}
