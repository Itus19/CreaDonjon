import type { RegimeAggregate } from "./template";
import type { CastOptions } from "./casting";

/**
 * V3.2-113 (noyau) — Les deux réglages de partie (specs/intrigues.md §7) mis
 * en chiffres. L'écran viendra avec « Nouvelle partie » (V3.2-91) et les
 * réglages en cours de partie (V3.2-105) ; ce module dit seulement ce que
 * chaque niveau change.
 *
 * Un changement de réglage vaut pour l'avenir : ces fonctions disent combien
 * d'intrigues doivent tourner, jamais lesquelles supprimer.
 */

export const INTRIGUE_DENSITIES = ["calm", "ordinary", "turbulent"] as const;
export type IntrigueDensity = (typeof INTRIGUE_DENSITIES)[number];
export const DEFAULT_INTRIGUE_DENSITY: IntrigueDensity = "ordinary";

export const DESTINIES = ["anonymous", "notable", "heroic", "chosen"] as const;
export type Destiny = (typeof DESTINIES)[number];
export const DEFAULT_DESTINY: Destiny = "notable";

/** Intrigues actives dans une ville moyenne (5 000 habitants, régime neutre). */
const BASE: Record<IntrigueDensity, number> = { calm: 0.5, ordinary: 1.5, turbulent: 3 };
/** Semaines de répit après un dénouement, avant qu'une nouvelle intrigue germe dans la même ville. */
const COOLDOWN_WEEKS: Record<IntrigueDensity, number> = { calm: 8, ordinary: 4, turbulent: 2 };
const AVERAGE_POPULATION = 5_000;

/**
 * La cible d'intrigues actives d'une ville : la base du réglage, multipliée
 * par la taille (racine de la population, bornée de 0,3 à 3) et par le
 * trouble du régime (de 0,5 à 1,5). Un agrégat absent vaut 0 (V3.2-33).
 *
 * Valeurs de départ, à ajuster en jouant.
 */
export function intrigueTarget(
  density: IntrigueDensity,
  population: number,
  regime: Partial<Record<RegimeAggregate, number>>,
): number {
  const size = Math.min(3, Math.max(0.3, Math.sqrt(Math.max(0, population) / AVERAGE_POPULATION)));
  const v = (k: RegimeAggregate) => regime[k] ?? 0;
  // De −1 (paisible et légitime) à +1 (en crise, gangrenée).
  const unrest = (-v("legitimacy") - v("stability") + v("crime") + v("corruption")) / 400;
  return Math.round(BASE[density] * size * (1 + 0.5 * unrest));
}

/** Une intrigue peut-elle germer cette semaine dans cette ville ? */
export function canGerminate(
  density: IntrigueDensity,
  activeCount: number,
  target: number,
  weeksSinceLastEnd: number | null,
): boolean {
  if (activeCount >= target) return false;
  return weeksSinceLastEnd === null || weeksSinceLastEnd >= COOLDOWN_WEEKS[density];
}

/**
 * Ce que la destinée change au casting. Elle ne touche jamais aux dés : elle
 * change seulement qui le monde remarque. Le fil rouge des destinées
 * héroïque et élu·e viendra avec V3.2-114.
 */
export function destinyCastOptions(destiny: Destiny): Pick<CastOptions, "playerMayTakeRoles"> {
  return { playerMayTakeRoles: destiny !== "anonymous" };
}

/** Les destinées qui tirent un fil rouge au lancement (V3.2-114). */
export function destinyHasThread(destiny: Destiny): boolean {
  return destiny === "heroic" || destiny === "chosen";
}
