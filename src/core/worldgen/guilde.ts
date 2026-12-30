import type { SettlementBlockData } from "../schemas/blocks/settlement";
import { haute } from "./finances";
import type { FormeDeSociete } from "./groupes";
import { empriseDe, type Regime } from "./regimeAxes";
import type { StatutDeGuilde } from "./societe";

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
/** À partir de quel cran des maisons de plusieurs villes se donnent un siège (il y faut aussi des alliances vivantes, V4-279). */
export const corpsPermis = (cran: CranDeGuilde | undefined): boolean => cran === "regional" || cran === "everywhere";
/** Combien de bandes chassées en vingt ans font naître la maison. */
export const primesPourUneMaison = (cran: CranDeGuilde | undefined): number => (cran === "everywhere" ? 1 : 2);

// ——— Sa place dans un État (§11.2) ————————————————————————————————————————————

export interface EtatDeLaGuilde {
  /** En combien de mains sont les pouvoirs ; `null` là où le monde ne lit pas ses régimes. */
  pouvoirs: Regime["powers"] | null;
  /** De −1 à 1. */
  emprise: number;
  forme: FormeDeSociete;
  /** Les valeurs de la capitale, dans l'ordre de `VALEURS`. */
  valeurs: readonly (number | null)[];
  /** Le trône paie une armée de métier. */
  armeeDeMetier: boolean;
  /** Elle a pris part à une contestation que le pouvoir a brisée. */
  chassee: boolean;
}

/** Les armes sont à une caste, ou à des soldats que le trône paie : nul autre n'en porte. */
const armesReservees = (e: EtatDeLaGuilde): boolean => e.armeeDeMetier || e.forme === "castes" || (haute(e, "rank") && haute(e, "warlike"));

/** La première ligne vraie l'emporte ; déduit, jamais gardé (règle 16). */
export function statutDeLaGuilde(e: EtatDeLaGuilde): StatutDeGuilde {
  const emprise = empriseDe(e.emprise);
  const uneMain = e.pouvoirs === "one";
  if (e.chassee || emprise === "mobilizes" || (uneMain && armesReservees(e))) return "banned";
  if (uneMain && emprise === "watches") return "state_run";
  if (e.forme === "merchant" || e.forme === "scribal" || haute(e, "law")) return "chartered";
  return "tolerated";
}
/** À l'échelle régionale, la guilde ne tient de maison que là où le pouvoir l'a reconnue. */
export const reconnue = (s: StatutDeGuilde): boolean => s === "state_run" || s === "chartered";

/** Pour le MJ. */
export const PHRASE_DU_STATUT: Readonly<Record<StatutDeGuilde, string>> = {
  banned: "le pouvoir l'a interdite : ce qu'il en reste se cache",
  state_run: "le pouvoir nomme qui la tient et lit son registre",
  chartered: "elle a sa charte, et verse le dixième de ses parts au trésor",
  tolerated: "le pouvoir ne lui doit rien et ne lui demande rien",
};

// ——— Les lieux (§11.4) ————————————————————————————————————————————————————————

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
