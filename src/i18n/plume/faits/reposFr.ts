import type { Phrases } from "./morceaux";

/**
 * V4-315 — Le temps qui passe, le repos, la cueillette et la chasse. La ligne
 * (heures, points de vie, jets, poids) se compose là où la règle s'applique et
 * arrive toute faite : le fait range à côté ce que la plume raconte.
 */
const saLigne: Phrases[string] = (f) => f.texte ?? "";

export const REPOS = {
  /** « Huit heures passent. Il est maintenant… » */
  temps_passe: saLigne,
  /** `moyen.cle` : « applique », « trop_court », « trop_tot » ; `mesures.heure` : l'heure du réveil. */
  repos_long: saLigne,
  /** Un sommeil interrompu ; `moyen.nom` : ce qui réveille ; `mesures.minutes` : le sommeil pris. */
  nuit_coupee: saLigne,
  /** Le rêve qui prive du repos. */
  nuit_hantee: saLigne,
  /** `issue` : le repos vaut, ou la pause était trop courte. */
  repos_court: saLigne,
  /** Le bouton de la fiche à la rescousse d'un repos non appliqué. */
  repos_non_applique: saLigne,

  /** `moyen.cle` : ce qu'on cherchait ; `moyen.nom` : ce qu'on reconnaît de la prise ; `mesures.quantite` : les espèces qu'on ne reconnaît pas. */
  cueillette: saLigne,
  /** `cible` : la bête, si sa piste est trouvée ; `mesures.minutes`. */
  traque: saLigne,
  /** `cible` : la bête ; `issue` : on en tire quelque chose, ou rien. */
  depecage: saLigne,
} as const satisfies Phrases;
