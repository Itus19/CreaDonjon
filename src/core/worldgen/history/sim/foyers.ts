/**
 * V4-330 (`specs/societes.md` §4.7) — ce que la parenté des villes fait à
 * l'histoire : trois nombres par ville, relus une fois par génération par
 * `parente.ts` et lus chaque année par les naissances, les bandes, les lois
 * contestées et les classes. La parenté elle-même reste déduite, jamais gardée ;
 * ces nombres vivent dans l'état parce que l'année suivante en dépend, et qu'une
 * histoire qui reprend doit reprendre au même point.
 *
 * Absents d'un monde où la parenté est restée simple : tout s'y lit neutre.
 */
export interface FoyersSim {
  /** Le facteur des naissances, de 0,9 à 1,1. */
  naissances: number[];
  /** La part des adultes que rien ne retient : sans conjoint possible, ou sans part d'héritage (0 à 0,3). */
  sansAttaches: number[];
  /** Ce que les partages ont ôté à la part « qui possède », de génération en génération (0 à 0,5). */
  morcele: number[];
  /** V4-387 — la part des filles qui manquent à la génération qui grandit : elle pèsera sur la suivante. Absent d'un instantané écrit avant. */
  filles?: number[];
}

export const foyersInitiaux = (n: number): FoyersSim => ({ naissances: new Array<number>(n).fill(1), sansAttaches: new Array<number>(n).fill(0), morcele: new Array<number>(n).fill(0), filles: new Array<number>(n).fill(0) });

type AvecFoyers = { foyers?: FoyersSim };
export const naissancesDesFoyers = (state: AvecFoyers, i: number): number => state.foyers?.naissances[i] ?? 1;
export const sansAttachesDe = (state: AvecFoyers, i: number): number => state.foyers?.sansAttaches[i] ?? 0;
export const morceleDe = (state: AvecFoyers, i: number): number => state.foyers?.morcele[i] ?? 0;
