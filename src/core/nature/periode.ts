import type { Climate } from "../weather/climate";
import { seasonOf } from "../weather/season";
import type { Period } from "./catalogue";

/** La saison d'un lieu, lue dans son climat (V4-75) : à part de la réserve, pour qui n'a pas besoin du catalogue. Module PUR. */

/** Un climat est tropical quand son mois le plus froid reste au-dessus de 18 °C (Köppen)… */
const TROPICAL_MOIS_FROID_C = 18;
/** … et qu'il y pleut : un désert chaud n'a pas de saison des pluies. */
const TROPICAL_HUMIDITE_MIN = 20;

export type PeriodeDuLieu = Exclude<Period, "all_year">;

/** La période d'une date dans un climat, au vocabulaire du catalogue ; `null` sans date réglée. */
export function periodeDe(climat: Climate, phase: number | null): PeriodeDuLieu | null {
  if (phase === null) return null;
  if (climat.meanTempC - climat.seasonalAmplitudeC >= TROPICAL_MOIS_FROID_C && climat.humidity >= TROPICAL_HUMIDITE_MIN) {
    // Comme `weatherAt` : la pluie culmine à la phase 0,5.
    const p = phase - Math.floor(phase);
    return p >= 0.25 && p < 0.75 ? "wet" : "dry";
  }
  return seasonOf(phase);
}

/** V4-385 — la saison où naissent les bêtes sauvages : le printemps, ou le début des pluies là où il n'y a pas de printemps. */
export function saisonDesNaissances(climat: Climate, phase: number | null): boolean {
  const periode = periodeDe(climat, phase);
  if (periode === "spring") return true;
  return periode === "wet" && phase !== null && phase - Math.floor(phase) < 0.5;
}
