import { yearLength } from "../calendar/sortKey";
import { dayOfYearNumber } from "../calendar/navigation";
import type { CalendarConfig } from "../calendar/types";
import { sceneCalendarDate, type GameTime } from "../rules/scene";
import type { FamilleDeDenree } from "../economie/familles";
import type { PriceListGroup } from "../schemas/blocks/priceList";
import type { RoomsBlockData } from "../schemas/blocks/rooms";
import { DEFAULT_WORLD_CLIMATE, type Climate } from "./climate";
import { exposureHere, perceivedCues, type Exposure, type WeatherCue } from "./perceived";
import { minutesAbsolues } from "../rules/objetDuMonde";
import { sousLeCiel, type CielAppele } from "./cielAppele";
import { yearPhase } from "./season";
import { weatherAt, type Weather } from "./weather";
import { REPERE_DE_REPLI, type RepereDeLAnnee } from "../worldgen/passages";

/**
 * ME-5 — La météo d'une scène à une heure donnée : la colle entre l'horloge
 * de la scène, le calendrier du monde, le climat du lieu et ses pièces.
 * Pure : le serveur lit une fois ce qu'il faut (`loadWeatherContext`) et
 * peut recalculer à n'importe quelle heure sans relire.
 */
export interface WeatherContext {
  climate: Climate;
  seed: number;
  calendar: CalendarConfig;
  roomBlocks: RoomsBlockData[];
  /** Le lieu a une carte des prix : un bâtiment, même sans pièces décrites. */
  buildingHint: boolean;
  /** V4-92 : l'altitude du lieu (bloc `settlement`, ou la ville la plus proche sur la route), pour la haute altitude. */
  elevationM?: number | null;
  /** V4-92 : le biome du lieu, pour la tempête de sable. */
  biome?: string | null;
  /** V5-40 : le ciel qu'un sort a posé sur ce lieu ; il recouvre le temps du jour tant qu'il tient. */
  ciel?: CielAppele;
  /** V4-307 : ce que la carte des prix du lieu propose, pour ce qui s'y sent. */
  offres?: readonly { group: PriceListGroup; family?: FamilleDeDenree }[];
}

export interface SceneWeather {
  weather: Weather;
  exposure: Exposure;
  cues: WeatherCue[];
}

/** Le cœur de l'hiver : le milieu du mois le plus froid (`coldestMonth`, le premier mois s'il n'est pas réglé). */
export function midwinterDayOf(calendar: CalendarConfig): number {
  const month = Math.min(Math.max(calendar.coldestMonth ?? 1, 1), calendar.months.length);
  const days = calendar.months[month - 1]?.days ?? 1;
  return dayOfYearNumber({ year: 0, month, day: Math.floor(days / 2) + 1 }, calendar);
}

/** La position dans l'année du jour de scène, `null` sans date « aujourd'hui » réglée au jour (§4.5). */
export function scenePhase(day: number, calendar: CalendarConfig, latitude: number): number | null {
  const date = sceneCalendarDate(day, calendar);
  const length = yearLength(calendar);
  if (date === null || date.month === null || date.day === null || length <= 0) return null;
  return yearPhase({
    dayOfYear: dayOfYearNumber({ year: date.year, month: date.month, day: date.day }, calendar),
    yearLength: length,
    latitude,
    midwinterDay: midwinterDayOf(calendar),
  });
}

/** V4-215 — la même position, en repère que la scène garde pour savoir quelle semaine de l'année est ce jour, sans relire le calendrier. */
export function repereDeLAnnee(calendar: CalendarConfig, latitude: number): RepereDeLAnnee {
  const phase = scenePhase(0, calendar, latitude);
  const longueur = yearLength(calendar);
  return phase === null ? REPERE_DE_REPLI : { longueur, decalage: phase * longueur };
}

/** Le même, à la latitude de la ville (celle du monde par défaut, sans climat connu). */
export function repereDeLaVille(calendar: CalendarConfig, settlement: { climate?: { latitude?: number } } | null | undefined): RepereDeLAnnee {
  return repereDeLAnnee(calendar, settlement?.climate?.latitude ?? DEFAULT_WORLD_CLIMATE.latitude);
}

export function weatherForScene(ctx: WeatherContext, time: GameTime, roomName: string | null): SceneWeather {
  const duJour = weatherAt({
    climate: ctx.climate,
    phase: scenePhase(time.day, ctx.calendar, ctx.climate.latitude),
    absoluteDay: time.day,
    hour: time.hour,
    seed: ctx.seed,
  });
  const weather = ctx.ciel && minutesAbsolues(time) < ctx.ciel.jusquA ? sousLeCiel(duJour, ctx.ciel.ciel) : duJour;
  const exposure = exposureHere({ roomBlocks: ctx.roomBlocks, roomName, buildingHint: ctx.buildingHint });
  return { weather, exposure, cues: perceivedCues(weather, exposure) };
}
