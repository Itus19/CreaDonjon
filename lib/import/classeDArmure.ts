/**
 * V6-19 — la ligne de repli d'un monstre écrivait la CA du SRD telle quelle
 * (`[{"type":"natural","value":19}]`). Fonctions pures, partagées par l'import
 * et la réparation des fiches déjà en base.
 */

/** La valeur d'une classe d'armure du SRD : un nombre, ou la première entrée de la liste. */
export function valeurDeClasseDArmure(ac: unknown): string {
  const valeur = Array.isArray(ac) ? (ac[0] as { value?: unknown } | undefined)?.value : ac;
  return typeof valeur === "number" ? String(valeur) : "?";
}

/** Remet la valeur à la place du JSON dans « CA […], PV » ; tout autre texte revient tel quel. */
export function reparerTexteDeCa(texte: string): string {
  return texte.replace(/CA \[\{"type":"[a-z]+","value":(\d+).*?\}\], PV/, "CA $1, PV");
}
