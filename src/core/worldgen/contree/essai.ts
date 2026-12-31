import type { MapGeometryBlockData } from "../../schemas/blocks/mapGeometry";
import { BIOMES, type Biome } from "../biomes";
import { zWorldSite } from "../world";
import { indexerLaContree, type MondeAIndexer, type MondeDeLaContree } from "./monde";

/**
 * Un monde d'essai pour la contrée, partagé par les tests : douze cellules
 * carrées de 40 km, quatre par rangée. La mer à l'ouest de la rangée du haut,
 * un fleuve du nord-est au sud, une route d'ouest en est au milieu, trois
 * villes. `biome` et `hauteur` changent tout le pays d'un coup.
 */
export function mondeDEssai(p: { biome?: Biome; hauteur?: number; temperature?: number; pluie?: number; population?: number; graine?: number } = {}): { monde: MondeDeLaContree; geo: MapGeometryBlockData; aIndexer: MondeAIndexer } {
  const [colonnes, rangees, cote] = [4, 3, 100];
  const n = colonnes * rangees;
  const biome = BIOMES.indexOf(p.biome ?? "grassland");
  const terre = <T,>(mer: T, sol: T) => Array.from({ length: n }, (_, c) => (c === 0 ? mer : sol));
  const vertices = Array.from({ length: (colonnes + 1) * (rangees + 1) }, (_, v) => [(v % (colonnes + 1)) * cote, Math.floor(v / (colonnes + 1)) * cote]).flat();
  const centre = (c: number) => [(c % colonnes) * cote + cote / 2, Math.floor(c / colonnes) * cote + cote / 2] as const;
  const geo: MapGeometryBlockData = {
    __v: 1,
    width: (colonnes * cote) / 10,
    height: (rangees * cote) / 10,
    kmPerUnit: 4,
    vertices,
    cells: {
      center: Array.from({ length: n }, (_, c) => [...centre(c)]).flat(),
      vertices: Array.from({ length: n }, (_, c) => {
        const v = Math.floor(c / colonnes) * (colonnes + 1) + (c % colonnes);
        return [v, v + 1, v + colonnes + 2, v + colonnes + 1];
      }),
      height: terre(5, p.hauteur ?? 26),
      biome: terre(0, biome),
      state: terre(null, "s-1"),
      water: terre(1, 0) as (0 | 1 | 2)[],
      temp: terre(p.temperature ?? 11, p.temperature ?? 11),
      prec: terre(p.pluie ?? 55, p.pluie ?? 55),
    },
    climate: { latN: 50, latT: 10, heightExponent: 2 },
    rivers: [{ cells: [3, 2, 6, 10], width: 1.1 }],
    routes: [{ kind: "road", points: [...centre(4), ...centre(5), ...centre(6), ...centre(7)] }],
    coasts: [],
    sites: [
      { id: "b-1", x: centre(5)[0], y: centre(5)[1] },
      { id: "b-2", x: centre(7)[0], y: centre(7)[1] },
      { id: "b-3", x: centre(9)[0] - 20, y: centre(9)[1] + 10 },
    ],
  };
  const ville = (id: string, name: string, population: number) =>
    zWorldSite.parse({ id, name, stateId: null, cultureId: null, settlement: { __v: 1, seed: 7, population, zone: "bourg", wealth: "modeste", biome: p.biome ?? "grassland", peoples: [], trades: [] } });
  const aIndexer: MondeAIndexer = {
    seed: p.graine ?? 936788045,
    sites: [ville("b-1", "Hornver", p.population ?? 6_000), ville("b-2", "Ostral", p.population ?? 3_000), ville("b-3", "Gué-Salé", p.population ?? 1_500)],
    links: [
      { a: "b-1", b: "b-2", kind: "road", distanceKm: 80 },
      { a: "b-1", b: "b-3", kind: "trail", distanceKm: 42 },
    ],
  };
  return { monde: indexerLaContree(geo, aIndexer), geo, aIndexer };
}
