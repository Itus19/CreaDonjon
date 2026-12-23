import { sceneCalendarDate } from "@/src/core/rules/scene";
import { formatGameDate } from "@/src/core/calendar/formatDate";
import { weekdayNameForDate } from "@/src/core/calendar/weekday";
import type { CalendarConfigInput } from "@/src/core/schemas/calendar";

/**
 * V3-D2 — La date de la scene, formatee ("Mercredi 12 mars 1247"), pour
 * l'en-tete d'etat. `null` si le calendrier du monde n'a pas de date
 * "aujourd'hui" reglee a la precision du jour (`sceneCalendarDate`) : on
 * omet plutot que d'afficher une date inventee, meme principe que la
 * meteo d'avant ME-5.
 *
 * Fonction pure, sortie de `src/server/services/soloScene.ts` pour casser le
 * cycle d'import soloScene <-> turnContext.
 */
export function sceneDateLabel(sceneDay: number, calendar: CalendarConfigInput): string | null {
  const date = sceneCalendarDate(sceneDay, calendar);
  if (date === null) return null;
  const weekday = weekdayNameForDate(date, calendar);
  const formatted = formatGameDate(date, calendar);
  return weekday ? `${weekday} ${formatted}` : formatted;
}
