import { z } from "zod";
import { zCampaignTableSettings } from "@/src/core/campaigns/tableSettings";
import { isGameSeed } from "@/src/core/worldgen/gameSeed";
import { deriveSeed } from "@/src/core/worldgen/seed";
import { CALENDAR_PRESET_KEYS } from "@/src/core/calendar/presets";
import { startCalendar } from "@/src/core/calendar/startDate";
import { SEASONS } from "@/src/core/weather/season";
import type { CalendarConfig } from "@/src/core/calendar/types";

/**
 * V3.2-91 — ce que l'écran « Nouvelle partie » envoie au serveur. La carte
 * importée ne passe pas par ici : elle se convertit dans le navigateur et
 * part par la route d'import (un fichier de 7 Mo ne tient pas dans une
 * action serveur), puis ses réglages par la route des réglages de table.
 */
/**
 * V3.2-184 — la section « Le temps » : le modèle de calendrier, la façon de
 * choisir la date de départ, et l'année (celle de la carte pour une carte
 * importée, choisie pour un monde vierge). Un monde copié garde les siens.
 */
export const zTempsDeLaPartie = z.object({
  calendrier: z.enum(CALENDAR_PRESET_KEYS),
  depart: z.discriminatedUnion("mode", [
    z.object({ mode: z.literal("random") }),
    z.object({ mode: z.literal("season"), season: z.enum(SEASONS) }),
    z.object({ mode: z.literal("exact"), month: z.number().int().min(1).max(24), day: z.number().int().min(1).max(60) }),
  ]),
  annee: z.number().int().min(-100_000).max(100_000),
});
export type TempsDeLaPartie = z.infer<typeof zTempsDeLaPartie>;

/** Le calendrier du monde neuf, date du jour comprise. Le hasard part de la graine de la partie : même graine, même date. */
export function calendrierDeLaPartie(temps: TempsDeLaPartie, worldSeed: number): CalendarConfig {
  return startCalendar(temps.calendrier, temps.depart, temps.annee, deriveSeed(worldSeed, "date-de-depart"));
}

const zCommun = z.object({
  name: z.string().trim().min(1, "Le nom est requis.").max(100, "100 caractères maximum."),
  worldSeed: z.number().refine(isGameSeed, "La graine est un entier de 1 à 4 294 967 295."),
  reglages: zCampaignTableSettings,
});

export const zNouvellePartie = z.discriminatedUnion("source", [
  zCommun.extend({ source: z.literal("vierge"), rulesetId: z.guid(), temps: zTempsDeLaPartie }),
  zCommun.extend({ source: z.literal("monde"), sourceWorldId: z.guid() }),
]);
export type NouvellePartieInput = z.input<typeof zNouvellePartie>;
