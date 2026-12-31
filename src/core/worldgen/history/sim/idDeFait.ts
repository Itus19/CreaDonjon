import type { GenreDeFait } from "./faits";

/** L'identifiant d'un fait qui pèse : son genre, son année, son sujet. À part de `faits.ts`, que `vivants.ts` ne peut importer sans boucle. */
export const idDeFait = (genre: GenreDeFait, annee: number, sujet: string): string => `${genre}:${annee}:${sujet}`.slice(0, 200);
