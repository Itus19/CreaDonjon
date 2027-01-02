import type { MapGeometryBlockData } from "../schemas/blocks/mapGeometry";
import { BIOMES } from "./biomes";

/**
 * V5-18 — une carte d'essai toute en relief, pour les chemins : des cellules
 * carrées de 20 km, sans mer ni fleuve, dont le test donne les hauteurs (l'unité
 * d'Azgaar : 20 au niveau de la mer, 52 vers 1 000 m, 62 vers 1 750 m).
 */
export const COLONNES = 12;
export const RANGEES = 8;
export const caseDe = (x: number, y: number): number => y * COLONNES + x;

export function carteDeRelief(hauteur: (x: number, y: number) => number, rivieres: number[][] = [], pluie = 40): MapGeometryBlockData {
  const cote = 100;
  const n = COLONNES * RANGEES;
  const toutes = <T,>(f: (c: number) => T) => Array.from({ length: n }, (_, c) => f(c));
  return {
    __v: 1,
    width: (COLONNES * cote) / 10,
    height: (RANGEES * cote) / 10,
    kmPerUnit: 2,
    vertices: Array.from({ length: (COLONNES + 1) * (RANGEES + 1) }, (_, v) => [(v % (COLONNES + 1)) * cote, Math.floor(v / (COLONNES + 1)) * cote]).flat(),
    cells: {
      center: toutes((c) => [(c % COLONNES) * cote + 50, Math.floor(c / COLONNES) * cote + 50]).flat(),
      vertices: toutes((c) => {
        const v = Math.floor(c / COLONNES) * (COLONNES + 1) + (c % COLONNES);
        return [v, v + 1, v + COLONNES + 2, v + COLONNES + 1];
      }),
      height: toutes((c) => hauteur(c % COLONNES, Math.floor(c / COLONNES))),
      biome: toutes(() => BIOMES.indexOf(pluie > 150 ? "temperate_rainforest" : "grassland")),
      state: toutes(() => null),
      water: toutes(() => 0 as const),
      temp: toutes(() => 11),
      prec: toutes(() => pluie),
    },
    climate: { latN: 50, latT: 10, heightExponent: 2 },
    rivers: rivieres.map((cells) => ({ cells, width: 1 })),
    routes: [],
    coasts: [],
    sites: [],
  };
}
