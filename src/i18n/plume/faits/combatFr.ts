import type { Phrases } from "./morceaux";

/**
 * V4-313 — Les faits du combat. Leur phrase porte trop de morceaux facultatifs
 * (l'approche, les avantages, l'abri, la réaction, les sauvegardes, les bottes)
 * pour se recomposer d'ici : le service écrit la ligne des chiffres et la donne
 * au fait (`texte`), qui range à côté ce que la plume raconte. Au journal, cette
 * ligne n'est pas écrite deux fois (`rangerLesFaits`).
 */
const saLigne: Phrases[string] = (f) => f.texte ?? "";

export const COMBAT = {
  /** Une attaque et son issue. `mesures` : le total contre la CA (`dd`), les dégâts, la part des points de vie. */
  coup: saLigne,
  /** Des points de vie perdus ou rendus ; `a_zero` quand la créature tombe. */
  pv: saLigne,
  /** Un état posé. `moyen.cle` : sa clé. */
  etat: saLigne,
  /** Une sauvegarde contre un sort. */
  sauvegarde_au_sort: saLigne,
  approche: saLigne,
  se_releve: saLigne,
  tient_bon: saLigne,
  /** `retenu` : il veut fuir et ne le peut pas. */
  fuite: saLigne,
  reddition: saLigne,
  fin_du_combat: saLigne,
} as const satisfies Phrases;
