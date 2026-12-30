import type { SettlementBlockData } from "../schemas/blocks/settlement";

/**
 * V4-352 (specs/societes.md §11, ADR 0209) — la guilde d'aventure : le réglage
 * du monde qui borne ce que l'histoire peut en faire naître, et la forme que
 * prend la maison d'une ville. La maison elle-même est une institution
 * (`societe.ts`) qui vit dans `history/sim/societe.ts`. Module PUR.
 */

/** Du monde d'aujourd'hui (aucune, le défaut) à la guilde qu'on trouve partout. */
export const CRANS_DE_GUILDE = ["none", "mercenary", "small", "regional", "everywhere"] as const;
export type CranDeGuilde = (typeof CRANS_DE_GUILDE)[number];

/** À partir de quel cran une ville peut garder sa maison. Un monde sans réglage n'en a pas. */
export const maisonPermise = (cran: CranDeGuilde | undefined): boolean => cran === "small" || cran === "regional" || cran === "everywhere";
/** Combien de bandes chassées en vingt ans font naître la maison. */
export const primesPourUneMaison = (cran: CranDeGuilde | undefined): number => (cran === "everywhere" ? 1 : 2);

export const FORMES_DE_MAISON = ["board", "counter", "hall"] as const;
export type FormeDeMaison = (typeof FORMES_DE_MAISON)[number];

/** Sous tant d'habitants, un village : des affiches clouées, personne pour tenir un registre. */
const VILLAGE = 1_000;

/** Un panneau, un comptoir ou une salle, selon la ville et la force (1 à 10) ; déduit, jamais gardé (règle 16). */
export function formeDeLaMaison(ville: Pick<SettlementBlockData, "population" | "zone">, force: number): FormeDeMaison {
  if (ville.population < VILLAGE || force < 3) return "board";
  return ville.zone !== "bourg" && force > 6 ? "hall" : "counter";
}

export const USAGE_DE_LA_FORME: Readonly<Record<FormeDeMaison, string>> = {
  board: "des affiches clouées à la maison commune promettent une prime, et l'on se fait payer par qui a affiché",
  counter: "un comptoir y tient le registre des primes, les paie et rachète les dépouilles",
  hall: "une grande salle y tient le registre des primes, sa table commune, sa salle d'armes et son coffre",
};
