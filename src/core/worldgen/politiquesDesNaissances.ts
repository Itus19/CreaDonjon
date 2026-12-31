/**
 * V4-387 (`specs/societes.md` §4.6 bis, point 3) — ce qu'une politique fait aux
 * naissances. Une aide en argent en déplace surtout la date, avec un effet
 * durable faible ; ce qui tient, c'est la garde des enfants (Bergsvik, Fauske et
 * Hart 2021). Une limite ne vaut que ce que vaut la main qui la tient, et elle a
 * un prix. Le sens vient des sources ; les nombres sont des choix maison. Module PUR.
 *
 * Lu là seulement où la parenté vit : ailleurs, les deux lois gardent leurs
 * effets d'avant (`TRACES`), et aucune histoire ne change.
 */

/** Une prime avance des naissances pendant dix ans ; ensuite, il en reste peu. */
export const ANS_DE_LA_PRIME = 10;
export const effetDeLaPrime = (ans: number): number => (ans < ANS_DE_LA_PRIME ? 1.1 : 1.03);

/** La part de la limite que le pouvoir obtient, de 0 à 1, selon son emprise (de −1 à 1) : tout sous une main ferme, la moitié sous une main ordinaire, rien quand il laisse faire. Le reste, ce sont des enfants cachés. */
export const partTenue = (emprise: number): number => Math.min(1, Math.max(0, 0.5 + emprise));
export const effetDeLaLimite = (emprise: number): number => 1 - 0.25 * partTenue(emprise);

/** Les enfants gardés : durable, tant qu'on paie. */
export const EFFET_DE_LA_GARDE = 1.08;

/** Là où la maison passe par les fils, une génération née sous la limite compte moins de filles : la suivante a moins de mères. */
export const FILLES_MANQUANTES = 0.06;
/** Et des enfants laissés grandissent sans maison. */
export const PART_DES_ABANDONS = 0.02;
