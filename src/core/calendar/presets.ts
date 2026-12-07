import { GREGORIAN_CALENDAR, REPUBLICAN_CALENDAR } from "./defaultCalendar";
import type { CalendarConfig } from "./types";

/**
 * Les modèles de calendrier (demande de l'auteur, 26 novembre 2026) : un
 * point de départ appliqué en un clic dans l'outil Calendrier, puis
 * modifiable comme le reste. Un modèle ne fixe que la forme de l'année
 * (mois, semaine, mois le plus froid) ; les ères et le jour actuel restent
 * ceux du monde.
 *
 * Domaine public seulement (CLAUDE.md : aucun nom emprunté à un calendrier
 * sous licence). Un modèle « D&D » viendra avec des noms maison : celui des
 * Royaumes oubliés n'est pas dans le SRD.
 */
export type CalendarShape = Pick<CalendarConfig, "months" | "weekdays" | "weekdayEpoch" | "coldestMonth">;

export const CALENDAR_PRESET_KEYS = ["gregorian", "republican"] as const;
export type CalendarPresetKey = (typeof CALENDAR_PRESET_KEYS)[number];

function shape(c: CalendarConfig): CalendarShape {
  return { months: c.months, weekdays: c.weekdays, weekdayEpoch: c.weekdayEpoch, coldestMonth: c.coldestMonth };
}

export const CALENDAR_PRESETS: Record<CalendarPresetKey, CalendarShape> = {
  gregorian: shape(GREGORIAN_CALENDAR),
  republican: shape(REPUBLICAN_CALENDAR),
};
