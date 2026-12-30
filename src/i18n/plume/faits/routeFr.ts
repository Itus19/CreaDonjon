import type { Phrases } from "./morceaux";

/**
 * V4-315 — Les faits de la route. Comme au combat, leur ligne (distances, durées,
 * jets) se compose dans `src/core/voyage/phrases.ts` et arrive toute faite : le
 * fait range à côté ce que la plume raconte.
 */
const saLigne: Phrases[string] = (f) => f.texte ?? "";

export const ROUTE = {
  /** `cible` : la destination ; `moyen.cle` : « mer » ou « terre » ; `mesures.jours` : ce qu'il faudra. */
  route_depart: saLigne,
  /** Un pas de route. `moyen.cle` : le terrain, ou « mer » ; `mesures.minutes`. */
  route_marche: saLigne,
  /** `moyen.cle` : le cran de trafic. */
  route_trafic: saLigne,
  route_traverse: saLigne,
  /** Une heure de marche forcée et sa sauvegarde. */
  route_effort: saLigne,
  route_campement: saLigne,
  route_relais: saLigne,
  /** Ce qui reste. `mesures.heures`, à l'allure du voyage. */
  route_reste: saLigne,
  route_demi_tour: saLigne,
  route_cap: saLigne,
  /** Un imprévu ; `moyen.nom` : ce qui s'en voit, sans chiffres. */
  route_imprevu: saLigne,
  /** `mesures.jours` : la durée du voyage entier ; `moyen` : le temps qu'il a fait et ce qu'on en retient ; `mesures.jour` : quel jour. */
  route_arrivee: saLigne,
  /** Un jour du carnet : le détail, sous le récit. */
  route_journee: saLigne,
  /** Un prix, un refus, un péage : la ligne suffit, la plume n'en raconte rien. */
  route_note: saLigne,
} as const satisfies Phrases;
