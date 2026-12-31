import type { Biome } from "./biomes";

/**
 * V5-8 — le climat ordinaire de chaque biome, pour ce que la carte ne dit pas.
 * Une seule table, que lisent la météo (`weather/climate.ts`), la fertilité
 * (`milieu.ts`) et l'histoire simulée : une ville a le même hiver dans son
 * ciel et dans ses récoltes. Ce fichier n'importe que le type du biome, pour
 * que les deux côtés le lisent sans cycle.
 *
 * Ordres de grandeur terrestres, au niveau de la mer, pas des mesures.
 */
export interface ClimatDuBiome {
  /** Température moyenne de l'année, en °C. */
  T: number;
  /** Pluie et humidité, de 0 (désert) à 100 (forêt pluvieuse) : l'échelle de `SettlementClimate.precipitation`. */
  P: number;
  /** Écart entre la moyenne de l'année et le cœur de l'été ou de l'hiver, en °C. */
  amplitude: number;
}

export const CLIMAT_DU_BIOME: Readonly<Record<Biome, ClimatDuBiome>> = {
  marine: { T: 14, P: 70, amplitude: 5 },
  hot_desert: { T: 26, P: 5, amplitude: 8 },
  cold_desert: { T: 6, P: 12, amplitude: 16 },
  savanna: { T: 25, P: 40, amplitude: 3 },
  grassland: { T: 10, P: 40, amplitude: 12 },
  tropical_seasonal_forest: { T: 25, P: 60, amplitude: 3 },
  temperate_deciduous_forest: { T: 10, P: 60, amplitude: 9 },
  tropical_rainforest: { T: 26, P: 90, amplitude: 1 },
  temperate_rainforest: { T: 10, P: 85, amplitude: 6 },
  taiga: { T: -1, P: 45, amplitude: 18 },
  tundra: { T: -8, P: 30, amplitude: 16 },
  glacier: { T: -20, P: 20, amplitude: 12 },
  wetland: { T: 11, P: 80, amplitude: 8 },
};
