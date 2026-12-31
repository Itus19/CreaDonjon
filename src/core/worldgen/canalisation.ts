import { PRATIQUANTS_POUR_MILLE, type PlaceDeLaMagie } from "./puissances";

/**
 * V5-37 (`specs/regles-sans-classes.md` §8) — qui canalise, dans ce monde :
 * personne (`none`), une personne sur mille (`reserved`), deux sur cent au
 * plus (`learned`, le monde d'avant ce réglage), vingt sur cent au plus
 * (`common`). Fixé à la création. Module PUR.
 */
export const CRANS_DE_CANALISATION = ["none", "reserved", "learned", "common"] as const;
export type CranDeCanalisation = (typeof CRANS_DE_CANALISATION)[number];

/** Jusqu'où la magie d'une ville peut monter dans l'histoire (0 à 1) : réservée, elle reste rare partout. */
const PLAFONDS: Readonly<Record<CranDeCanalisation, number>> = { none: 0, reserved: 0.39, learned: 1, common: 1 };
export const plafondDeMagie = (cran: CranDeCanalisation | undefined): number => PLAFONDS[cran ?? "learned"];

const FOIS_PLUS_COURANTE = 10;
/** Combien de gens pratiquent la magie dans une ville, pour mille. */
export function pratiquantsPourMille(place: PlaceDeLaMagie, cran: CranDeCanalisation = "learned"): number {
  if (cran === "none" || place === "absent") return 0;
  if (cran === "reserved") return 1;
  return PRATIQUANTS_POUR_MILLE[place] * (cran === "common" ? FOIS_PLUS_COURANTE : 1);
}
