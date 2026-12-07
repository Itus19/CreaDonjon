import type { Biome } from "../worldgen/biomes";

/**
 * V3.2-224 — Les terrains de voyage du SRD 5.2.1 (« Gameplay Toolbox »,
 * tableau « Travel Terrain ») et ce qu'ils règlent : le rythme maximal, la
 * distance à laquelle on aperçoit une rencontre, et les DD de cueillette,
 * de navigation et de recherche. Les sous-sols et la ville du tableau ne
 * servent pas sur la route ; la mer a sa propre vitesse (`voyage/vitesse.ts`).
 *
 * Données pures, recopiées du SRD (CC-BY-4.0, NOTICE.md).
 */
export const TRAVEL_TERRAINS = ["arctic", "coastal", "desert", "forest", "grassland", "hill", "mountain", "swamp"] as const;
export type TravelTerrain = (typeof TRAVEL_TERRAINS)[number];

export const PACES = ["slow", "normal", "fast"] as const;
export type Pace = (typeof PACES)[number];

export interface TerrainRules {
  maxPace: Pace;
  /** Distance de rencontre, en dés de dizaines de pieds : `{ count: 6, faces: 6 }` = 6d6 × 10 pieds. */
  encounterDistance: { count: number; faces: number };
  foragingDc: number;
  navigationDc: number;
  searchDc: number;
}

/**
 * L'arctique permet un rythme rapide seulement avec l'équipement voulu
 * (skis, raquettes) : le moteur ne le suit pas encore, il s'en tient donc
 * au rythme normal (écart assumé, noté dans le ticket).
 */
export const TERRAIN_RULES: Record<TravelTerrain, TerrainRules> = {
  arctic: { maxPace: "normal", encounterDistance: { count: 6, faces: 6 }, foragingDc: 20, navigationDc: 10, searchDc: 10 },
  coastal: { maxPace: "normal", encounterDistance: { count: 2, faces: 10 }, foragingDc: 10, navigationDc: 5, searchDc: 15 },
  desert: { maxPace: "normal", encounterDistance: { count: 6, faces: 6 }, foragingDc: 20, navigationDc: 10, searchDc: 10 },
  forest: { maxPace: "normal", encounterDistance: { count: 2, faces: 8 }, foragingDc: 10, navigationDc: 15, searchDc: 15 },
  grassland: { maxPace: "fast", encounterDistance: { count: 6, faces: 6 }, foragingDc: 15, navigationDc: 5, searchDc: 15 },
  hill: { maxPace: "normal", encounterDistance: { count: 2, faces: 10 }, foragingDc: 15, navigationDc: 10, searchDc: 15 },
  mountain: { maxPace: "slow", encounterDistance: { count: 4, faces: 10 }, foragingDc: 20, navigationDc: 15, searchDc: 20 },
  swamp: { maxPace: "slow", encounterDistance: { count: 2, faces: 8 }, foragingDc: 10, navigationDc: 15, searchDc: 20 },
};

/** Le terrain d'un biome d'Azgaar, à plat ; l'altitude en fait une colline ou une montagne (`terrainOfCell`). */
export const BIOME_TERRAIN: Record<Biome, TravelTerrain> = {
  marine: "coastal",
  hot_desert: "desert",
  cold_desert: "desert",
  savanna: "grassland",
  grassland: "grassland",
  tropical_seasonal_forest: "forest",
  temperate_deciduous_forest: "forest",
  tropical_rainforest: "forest",
  temperate_rainforest: "forest",
  taiga: "forest",
  tundra: "arctic",
  glacier: "arctic",
  wetland: "swamp",
};

/**
 * Altitudes d'Azgaar (20 = niveau de la mer, 100 = plus haut sommet) à
 * partir desquelles le pays devient colline puis montagne. Seuils choisis
 * d'après le rendu des cartes d'Azgaar, pas une règle : à ajuster au jeu.
 */
export const HILL_HEIGHT = 50;
export const MOUNTAIN_HEIGHT = 67;

export function terrainOfCell(biome: Biome, height: number | undefined): TravelTerrain {
  if (height !== undefined && height >= MOUNTAIN_HEIGHT) return "mountain";
  if (height !== undefined && height >= HILL_HEIGHT) return "hill";
  return BIOME_TERRAIN[biome];
}

const LENTEUR: Record<TravelTerrain, number> = { grassland: 0, coastal: 1, desert: 1, arctic: 1, forest: 2, hill: 2, swamp: 3, mountain: 4 };

/**
 * Le terrain dominant d'un tronçon (« predominant terrain » du SRD) : le plus
 * lent qui couvre au moins un quart du chemin (un col ralentit tout le
 * trajet), sinon le plus fréquent. Égalité : le plus lent.
 */
export function dominantTerrain(cells: readonly TravelTerrain[]): TravelTerrain | null {
  if (cells.length === 0) return null;
  const counts = new Map<TravelTerrain, number>();
  for (const t of cells) counts.set(t, (counts.get(t) ?? 0) + 1);
  const ranked = [...counts.entries()].sort((x, y) => LENTEUR[y[0]] - LENTEUR[x[0]]);
  const slow = ranked.find(([, n]) => n * 4 >= cells.length);
  if (slow && LENTEUR[slow[0]] > 0) return slow[0];
  return [...counts.entries()].sort((x, y) => y[1] - x[1] || LENTEUR[y[0]] - LENTEUR[x[0]])[0][0];
}
