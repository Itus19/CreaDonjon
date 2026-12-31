/**
 * V4-377 (`specs/societes.md` §1.10 quater) — les métiers dont on sait qu'ils
 * parlent une langue de plus que celle du foyer. Des clés d'archétype de vie
 * (`archetypes.ts`). Choix maison.
 */

/** Ceux de la route et du comptoir parlent toujours la langue de commerce. */
export const METIERS_DE_LA_ROUTE: ReadonlySet<string> = new Set(["marchand_ambulant", "marchand_etabli", "personnel_de_lieu", "voyageur", "messager", "mercenaire", "saltimbanque", "revendeur"]);
/** Qui tient une charge, ou sert qui la tient, parle la langue de cour. */
export const METIERS_DE_CHARGE: ReadonlySet<string> = new Set(["noble", "garde", "messager"]);
/** Le clergé parle la langue du rite. */
export const METIERS_DE_LA_FOI: ReadonlySet<string> = new Set(["pretre"]);
/** À partir de tant d'âmes, une personne sur quatre parle la langue de commerce, quel que soit son métier. */
export const AMES_D_UNE_VILLE_DE_NEGOCE = 1_000;
