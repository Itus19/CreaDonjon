/**
 * V4-238 — Les âges d'une famille, tant que les espèces ne vivent pas
 * chacune leur temps (V4-41). Table par défaut de `specs/intrigues.md`
 * §16.2 : adulte à dix-huit ans, de dix-huit à quarante-cinq ans entre un
 * parent et son enfant. Quand V4-41 sera fait, l'âge adulte se lira dans l'espèce ;
 * les bornes de V4-49 valent déjà : aucune union avant l'âge adulte.
 *
 * Module PUR.
 */

export const AGE_ADULTE = 18;
export const ECART_PARENT_ENFANT_MIN = 18;
export const ECART_PARENT_ENFANT_MAX = 45;
/** Une durée de vie se tire entre ces bornes (point de départ, à régler avec V4-41). */
export const DUREE_DE_VIE_MIN = 50;
export const DUREE_DE_VIE_MAX = 90;

/** Les âges que dit le libellé d'un notable (« noble, d'âge mûr ») : l'âge s'y tire, à graine fixe. */
export function bornesDuLibelle(label: string): readonly [number, number] | null {
  if (label.includes("âgé")) return [56, 80];
  if (label.includes("mûr")) return [31, 55];
  if (label.includes("jeune")) return [18, 30];
  return null;
}
