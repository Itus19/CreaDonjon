import { SeededRng } from "../dice/rng";
import { yearPhase, seasonOf, type Season } from "../weather/season";
import { CALENDAR_PRESETS, type CalendarPresetKey } from "./presets";
import type { CalendarConfig, GameDate } from "./types";

/**
 * V3.2-184 — La date à laquelle commence une partie (écran « Nouvelle
 * partie », section « Le temps ») : exacte, tirée au hasard, ou tirée dans
 * une saison. Le tirage part de la graine de la partie, jamais de
 * `Math.random` : la même graine redonne la même date, comme le reste du
 * monde (specs/generation-du-monde.md §4.2). Pur : aucune horloge.
 *
 * La saison se lit comme la météo (specs/meteo.md §4) : depuis le mois le
 * plus froid du calendrier, dans l'hémisphère nord.
 */
export type StartDateChoice = { mode: "random" } | { mode: "season"; season: Season } | { mode: "exact"; month: number; day: number };

type Shape = Pick<CalendarConfig, "months" | "coldestMonth">;

/** Latitude de référence pour nommer une saison sans lieu : l'hémisphère nord. */
const NORTH = 45;

function dayDate(year: number, month: number, day: number): GameDate {
  return { year, month, day, precision: "day", end: null, label: null };
}

/** Le (mois, jour) du n-ième jour de l'année, 1-indexé. */
function fromDayOfYear(n: number, calendar: Shape): { month: number; day: number } {
  let reste = n;
  for (let i = 0; i < calendar.months.length; i++) {
    const days = calendar.months[i]!.days;
    if (reste <= days) return { month: i + 1, day: reste };
    reste -= days;
  }
  return { month: calendar.months.length, day: calendar.months[calendar.months.length - 1]!.days };
}

function dayOfYear(month: number, day: number, calendar: Shape): number {
  return calendar.months.slice(0, month - 1).reduce((n, m) => n + m.days, 0) + day;
}

function yearLengthOf(calendar: Shape): number {
  return calendar.months.reduce((n, m) => n + m.days, 0);
}

/** Le cœur de l'hiver : le milieu du mois le plus froid, comme `midwinterDayOf` (météo). */
function midwinter(calendar: Shape): number {
  const month = Math.min(Math.max(calendar.coldestMonth ?? 1, 1), calendar.months.length);
  return dayOfYear(month, Math.floor(calendar.months[month - 1]!.days / 2) + 1, calendar);
}

/** La saison d'un jour de l'année, au calendrier donné. */
export function seasonOfDate(date: { month: number | null; day: number | null }, calendar: Shape): Season {
  const n = dayOfYear(date.month ?? 1, date.day ?? 1, calendar);
  return seasonOf(yearPhase({ dayOfYear: n, yearLength: yearLengthOf(calendar), latitude: NORTH, midwinterDay: midwinter(calendar) }));
}

export function startDate(choice: StartDateChoice, calendar: Shape, year: number, seed: number): GameDate {
  if (choice.mode === "exact") {
    const month = Math.min(Math.max(1, Math.trunc(choice.month)), calendar.months.length);
    const day = Math.min(Math.max(1, Math.trunc(choice.day)), calendar.months[month - 1]!.days);
    return dayDate(year, month, day);
  }
  const rng = new SeededRng(seed);
  const total = yearLengthOf(calendar);
  const jours = Array.from({ length: total }, (_, i) => i + 1);
  const candidats = choice.mode === "season" ? jours.filter((n) => seasonOfDate(fromDayOfYear(n, calendar), calendar) === choice.season) : jours;
  // Une saison vide n'arrive qu'avec une année minuscule (un mois d'un jour) : on tire alors dans l'année entière.
  const tirage = candidats.length > 0 ? candidats : jours;
  const { month, day } = fromDayOfYear(tirage[rng.nextInt(tirage.length)]!, calendar);
  return dayDate(year, month, day);
}

/** Le calendrier d'un monde neuf : la forme du modèle choisi, sans ère, et sa date du jour au départ de la partie. */
export function startCalendar(preset: CalendarPresetKey, choice: StartDateChoice, year: number, seed: number): CalendarConfig {
  const shape = CALENDAR_PRESETS[preset];
  return { ...shape, eras: [], currentDate: startDate(choice, shape, year, seed) };
}
