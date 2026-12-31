import type { Phrases } from "./morceaux";

/**
 * V4-315 — Ce qui s'achète, se marchande, se fabrique et se paie avec le temps,
 * et les nouvelles qu'on apprend. La ligne porte le prix exact, les journées et
 * les dates ; elle se compose là où la règle s'applique et arrive toute faite.
 */
const saLigne: Phrases[string] = (f) => f.texte ?? "";

export const COMMERCE = {
  /** `moyen` : le sens de l'échange et ce qui change de main ; `mesures.pc` : le prix. Le geste du personnage le raconte (V4-319). */
  echange: saLigne,
  /** Engager, congédier, payer un sort ; `moyen.cle` dit lequel. */
  service: saLigne,
  /** Pourquoi ce prix s'écarte de l'ordinaire. */
  prix_explique: saLigne,
  /** `moyen` : « achat » ou « vente », et ce qu'a donné la discussion (`belle`, `reussite`, `tenu`, `vexe`) ; `mesures.pourcent`. */
  marchandage: saLigne,
  /** Une ligne que la plume laisse telle quelle : un refus, une réponse vide, une rencontre d'affaires. */
  note: saLigne,

  /** Des journées de travail ; `moyen` : l'atelier et l'ouvrage ; `issue` : fini ou à finir ; `mesures.jours`. */
  ouvrage: saLigne,
  fabrication_note: saLigne,

  /** Une semaine réglée ; `moyen.cle` : le palier vécu ; `issue` : le palier voulu, ou plus bas. */
  train_de_vie: saLigne,
  gages_verses: saLigne,
  /** `acteur` s'en va ; `issue` « echec » : faute de paie. */
  gages_finis: saLigne,
  /** Un mois de loyer échu ; `moyen.cle` : le toit ; `issue` : payé (`reussite`), dû (`partielle`), mis dehors (`echec`) ; `mesures.pc`. */
  logis: saLigne,
  /** Il prend un logis, le quitte ou règle ce qu'il doit (V4-351). */
  logis_choisi: saLigne,

  /** Une nouvelle entendue, avec sa date : la plume la cite sans y toucher. */
  nouvelle_apprise: saLigne,
  /** Une nouvelle que le personnage apporte avant tout le monde. */
  nouvelle_annoncee: saLigne,
} as const satisfies Phrases;
