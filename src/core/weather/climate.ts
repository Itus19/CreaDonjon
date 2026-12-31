import { z } from "zod";
import type { Biome } from "../worldgen/biomes";
import { seedForGame } from "../worldgen/gameSeed";
import { zFront, type Front } from "./front";
import { CLIMAT_DU_BIOME } from "../worldgen/climatDuBiome";

/**
 * Le climat d'un lieu (specs/meteo.md §3, ADR 0116) : ce que `weatherAt`
 * prend en entrée. Jamais lu dans une carte fixe : chaque partie a son
 * monde et sa carte, et le climat vient des fiches de CE monde (§2.6).
 */
export type Climate = {
  /** Température moyenne annuelle, en °C. */
  meanTempC: number;
  /** Écart entre la moyenne annuelle et le cœur de l'été (ou de l'hiver), en °C. */
  seasonalAmplitudeC: number;
  /** Humidité relative, de 0 (désert) à 100 (forêt pluvieuse). */
  humidity: number;
  /** Degrés, négatifs au sud : donne l'hémisphère et la saison des pluies sous les tropiques. */
  latitude: number;
  coastal: boolean;
  /** V5-15 : où l'on est sous les fronts du monde ; absent, le lieu a son ciel à lui. */
  front?: Front;
};

/**
 * Le climat importé de la carte, posé sur le bloc `settlement` (ME-7).
 * Tous les champs sont facultatifs : ce qui manque vient du biome. Ce sont
 * des faits de la carte, pas des valeurs calculées (règle absolue 16).
 */
export const zSettlementClimate = z.object({
  mean_temp_c: z.number().min(-60).max(60).optional(),
  precipitation: z.number().min(0).max(100).optional(),
  latitude: z.number().min(-90).max(90).optional(),
  elevation_m: z.number().min(-500).max(9000).optional(),
  coastal: z.boolean().optional(),
  /**
   * V3.2-195 — l'écart de température que l'histoire laisse au présent
   * (global plus celui de la région, en °C), et la sécheresse qui dure : des
   * faits de l'histoire simulée, posés à l'import comme la richesse. Absents
   * d'un monde sans histoire.
   */
  anomaly_c: z.number().min(-10).max(10).optional(),
  drought: z.boolean().optional(),
  /** V5-15 : la position du lieu sous les fronts du monde (`front.ts`). Absent d'une carte ou d'une partie d'avant : elle garde son ciel. */
  front: zFront.optional(),
});
export type SettlementClimate = z.infer<typeof zSettlementClimate>;

/** Le climat par défaut d'un monde, tant que ses lieux n'ont pas de climat (§3.3). */
export type WorldClimateDefault = { biome: Biome; latitude: number };
export const DEFAULT_WORLD_CLIMATE: WorldClimateDefault = { biome: "temperate_deciduous_forest", latitude: 45 };

/** Refroidissement avec l'altitude, °C par mètre (gradient moyen de l'atmosphère). */
const LAPSE_RATE = 0.0065;
/** V3.2-195 — une sécheresse en cours garde cette part de l'humidité : moins de nuages, moins de pluie. */
export const DROUGHT_HUMIDITY = 0.6;
/** La mer adoucit les saisons. */
const COASTAL_DAMPING = 0.6;

/**
 * Le climat d'un lieu, de la source la plus précise à la plus grossière :
 * le climat importé de la carte, puis les normales du biome, puis le climat
 * par défaut du monde (specs/meteo.md §3).
 *
 * L'altitude ne rafraîchit que les normales du biome : une température
 * importée d'Azgaar tient déjà compte du relief.
 */
export function climateOf(
  settlement: { biome?: Biome; climate?: SettlementClimate } | null,
  fallback: WorldClimateDefault
): Climate {
  const imported = settlement?.climate ?? {};
  const normal = CLIMAT_DU_BIOME[settlement?.biome ?? fallback.biome];
  const latitude = imported.latitude ?? fallback.latitude;
  const coastal = imported.coastal ?? false;

  // V3.2-195 : l'écart du présent s'ajoute à la normale ; une sécheresse en cours assèche l'air, donc la pluie.
  const meanTempC = (imported.mean_temp_c ?? normal.T - LAPSE_RATE * Math.max(0, imported.elevation_m ?? 0)) + (imported.anomaly_c ?? 0);
  const humidity = (imported.precipitation ?? normal.P) * (imported.drought ? DROUGHT_HUMIDITY : 1);

  // Avec une latitude importée, l'amplitude suit la distance à l'équateur ;
  // sinon, celle du biome fait foi (il dit déjà « continental » ou « tropical »).
  const rawAmplitude = imported.latitude === undefined ? normal.amplitude : Math.min(22, Math.max(1, 0.32 * Math.abs(latitude) - 1));
  const seasonalAmplitudeC = coastal ? rawAmplitude * COASTAL_DAMPING : rawAmplitude;

  return { meanTempC, seasonalAmplitudeC, humidity, latitude, coastal, ...(imported.front ? { front: imported.front } : {}) };
}

/** V5-15 — le même climat sous les fronts de cette partie : deux parties sur la même carte n'ont pas le même ciel (V3.2-90). */
export function climatDeLaPartie(climate: Climate, graineDePartie: number): Climate {
  return climate.front ? { ...climate, front: { ...climate.front, seed: seedForGame(graineDePartie, climate.front.seed) } } : climate;
}
