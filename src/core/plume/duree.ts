import { compter } from "./accord";

/** « une heure », « trois heures », « deux jours » : arrondi, comme on le dit ; une heure au moins. */
export function dureeDite(minutes: number): string {
  const heures = Math.max(1, Math.round(minutes / 60));
  return heures < 24 ? compter(heures, "heure")! : compter(Math.round(heures / 24), "jour")!;
}

export const majuscule = (s: string): string => (s === "" ? s : s[0]!.toLocaleUpperCase("fr") + s.slice(1));
