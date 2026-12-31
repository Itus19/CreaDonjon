import { describe, expect, it } from "vitest";
import { zMapGeometryBlockData, type MapGeometryBlockData } from "../schemas/blocks/mapGeometry";
import { azgaarToMapGeometry } from "./azgaar/geometry";
import { azgaarToAbstractWorld, zAzgaarExport } from "./azgaar/import";
import { petiteCarteClimat, petiteCarteDessinable } from "./azgaar/petiteCarte";
import { climatDe, climatsDuLien, ETAPES_MAX, guesDuLien, traceDuLien, ventDeLaLatitude, ventsDAzgaar } from "./climatDeLaCarte";
import { avecLesFronts, frontsDesVilles, versantDe } from "./frontsDeLaCarte";
import type { WorldExport } from "../schemas/worldExport";

const VENTS_1159 = [225, 45, 225, 315, 135, 315];

/** La petite carte dessinable, avec la grille et les coordonnées de la carte au climat. */
function carteAuClimat(winds: unknown = VENTS_1159) {
  const c = petiteCarteDessinable();
  const { grid, mapCoordinates } = petiteCarteClimat();
  return {
    ...c,
    grid,
    mapCoordinates,
    settings: { ...c.settings, heightExponent: "2", options: { map: { ...c.settings.options.map, climate: { winds } } } },
    pack: { ...c.pack, cells: c.pack.cells.map((x, g) => ({ ...x, g })) },
  };
}
const geometrie = (carte: unknown): MapGeometryBlockData => zMapGeometryBlockData.parse(azgaarToMapGeometry(carte, azgaarToAbstractWorld(zAzgaarExport.parse(carte))));

describe("climatDe — le climat d'un point quelconque (V5-9)", () => {
  it("rend la température, la pluie, l'altitude, la côte, la latitude et le vent de la cellule", () => {
    const ici = climatDe(geometrie(carteAuClimat()), { x: 250, y: 50 });
    expect(ici).toEqual({
      cellule: 2,
      biome: "temperate_deciduous_forest",
      eau: 0,
      climat: { mean_temp_c: 8, precipitation: 30, latitude: 49, elevation_m: 289, coastal: false },
      vent: 45,
    });
  });

  it("dit la côte d'une terre qui touche la mer ou un lac", () => {
    const geo = geometrie(carteAuClimat());
    expect(climatDe(geo, { x: 150, y: 50 })?.climat.coastal).toBe(true);
    expect(climatDe(geo, { x: 50, y: 50 })?.eau).toBe(1);
  });

  it("une carte importée avant n'a pas de climat, et sa géométrie reste valide", () => {
    const geo = geometrie(petiteCarteDessinable());
    expect(geo.cells.temp).toBeUndefined();
    expect(geo.climate).toBeUndefined();
    expect(climatDe(geo, { x: 250, y: 50 })).toBeNull();
    expect(climatsDuLien(geo, { from: "b-1", to: "b-2", kind: "road", km: 120 })).toBeNull();
  });

  it("une grille à trous se lit comme absente, la carte se dessine quand même", () => {
    const carte = carteAuClimat();
    const geo = geometrie({ ...carte, grid: { cells: carte.grid.cells.slice(0, 3) } });
    expect(geo.cells.temp).toBeUndefined();
    expect(geo.cells.height).toHaveLength(6);
  });
});

describe("les vents dominants d'Azgaar", () => {
  it("lit les deux formes : six bandes jusqu'à 1.162, des latitudes depuis", () => {
    const anciens = ventsDAzgaar(VENTS_1159);
    expect(anciens?.[1]).toEqual({ latitude: 45, direction: 45 });
    const neufs = [{ latitude: -45, direction: 115 }, { latitude: 80, direction: -120 }];
    expect(ventsDAzgaar(neufs)).toEqual([{ latitude: 80, direction: 240 }, { latitude: -45, direction: 115 }]);
  });

  it("ne garde rien d'une forme inconnue", () => {
    expect(ventsDAzgaar(undefined)).toBeUndefined();
    expect(ventsDAzgaar([1, 2, 3])).toBeUndefined();
    expect(ventsDAzgaar([{ latitude: 10, direction: 20 }, null])).toBeUndefined();
    expect(geometrie(carteAuClimat("rien")).climate).toEqual({ latN: 50, latT: 20, heightExponent: 2 });
  });

  it("donne à une latitude le vent de la bande la plus proche", () => {
    const vents = ventsDAzgaar(VENTS_1159);
    expect(ventDeLaLatitude(vents, 10)).toBe(225);
    expect(ventDeLaLatitude(vents, -50)).toBe(135);
    expect(ventDeLaLatitude(undefined, 10)).toBeNull();
  });
});

describe("climatsDuLien — les pays traversés", () => {
  const route = { from: "b-1", to: "b-2", kind: "road" as const, km: 120 };

  it("suit le tracé de la route de la carte, dans les deux sens", () => {
    const geo = geometrie(carteAuClimat());
    expect(traceDuLien(geo, route)?.map((p) => p.x)).toEqual([100, 250, 400]);
    expect(traceDuLien(geo, { ...route, from: "b-2", to: "b-1" })?.map((p) => p.x)).toEqual([400, 250, 100]);
  });

  it("à défaut de tracé, va tout droit ; sans ville placée, ne dit rien", () => {
    const geo = geometrie(carteAuClimat());
    expect(traceDuLien(geo, { from: "b-1", to: "b-3", kind: "trail", km: 170 })).toHaveLength(2);
    expect(traceDuLien(geo, { ...route, to: "b-99" })).toBeNull();
  });

  it("un lien dont la longueur ne colle pas à la route ne prend pas son tracé", () => {
    expect(traceDuLien(geometrie(carteAuClimat()), { ...route, km: 300 })).toHaveLength(2);
  });

  it("change de climat en chemin, et saute l'eau que longe une route de terre", () => {
    const etapes = climatsDuLien(geometrie(carteAuClimat()), route);
    expect(etapes?.[0].km).toBe(0);
    expect(etapes?.map((e) => e.climate.mean_temp_c)).toEqual([9, 8]);
    expect(etapes![1].km).toBeGreaterThan(0);
  });

  it("borne le nombre d'étapes", () => {
    const n = 40;
    const geo = {
      ...geometrie(carteAuClimat()),
      cells: {
        center: Array.from({ length: n }, (_, k) => [k * 100, 0]).flat(),
        vertices: Array.from({ length: n }, () => [0, 1, 2]),
        height: Array.from({ length: n }, () => 30),
        biome: Array.from({ length: n }, () => 4),
        state: Array.from({ length: n }, () => null),
        water: Array.from({ length: n }, () => 0 as const),
        temp: Array.from({ length: n }, (_, k) => k),
        prec: Array.from({ length: n }, () => 40),
      },
      routes: [],
      sites: [{ id: "a", x: 0, y: 0 }, { id: "b", x: 3900, y: 0 }],
    };
    const etapes = climatsDuLien(geo, { from: "a", to: "b", kind: "road", km: 1560 });
    expect(etapes).toHaveLength(ETAPES_MAX);
    expect([etapes![0].climate.mean_temp_c, etapes!.at(-1)!.climate.mean_temp_c]).toEqual([0, 39]);
  });
});

describe("les fronts posés sur la carte (V5-15)", () => {
  it("chaque ville reçoit son repère, le même front pour toutes", () => {
    const geo = geometrie(carteAuClimat());
    const fronts = [...frontsDesVilles(geo, 12).values()];
    expect(fronts).toHaveLength(geo.sites.length);
    expect(new Set(fronts.map((f) => f.seed))).toEqual(new Set([12]));
  });

  it("une carte importée avant les vents reste telle quelle, le monde source aussi", () => {
    const geo = geometrie(carteAuClimat());
    const site = geo.sites[0]!.id;
    const monde = (g: MapGeometryBlockData) =>
      ({
        blocks: [
          { blockType: "map_geometry", data: g },
          { blockType: "generated_world", data: { world: { seed: 3, sites: [{ id: site, settlement: { biome: "taiga" } }] } } },
          { blockType: "settlement", data: { siteId: site, biome: "taiga" } },
        ],
      }) as unknown as WorldExport;
    const ancien = monde(geometrie(petiteCarteDessinable()));
    expect(avecLesFronts(ancien)).toBe(ancien);
    const source = monde(geo);
    const avant = structuredClone(source);
    const ne = avecLesFronts(source);
    expect(source).toEqual(avant);
    const front = (ne.blocks[2]!.data as { climate: { front: unknown } }).climate.front;
    expect(front).toBeDefined();
    expect((ne.blocks[1]!.data as { world: { sites: { settlement: { climate: { front: unknown } } }[] } }).world.sites[0]!.settlement.climate.front).toEqual(front);
  });

  /** Six pays de 25 km d'ouest en est ; une chaîne au troisième. */
  const chaine = (mont = 80): MapGeometryBlockData => {
    const six = <T,>(v: T) => Array.from({ length: 6 }, () => v);
    const base = geometrie(carteAuClimat());
    return {
      ...base,
      width: 60,
      height: 10,
      kmPerUnit: 2.5,
      cells: { center: Array.from({ length: 6 }, (_, k) => [k * 100 + 50, 50]).flat(), vertices: Array.from({ length: 6 }, (_, k) => [k]), height: [25, 25, mont, 25, 25, 25], biome: six(6), state: six(null), water: six(0), temp: six(8), prec: six(30) } as MapGeometryBlockData["cells"],
    };
  };

  it("à l'est d'une chaîne, un vent d'ouest est sec ; à l'ouest il monte et pleut ; le vent tourné, c'est l'inverse", () => {
    const geo = chaine();
    const [ouest, est] = [{ x: 150, y: 50 }, { x: 350, y: 50 }];
    expect(versantDe(geo, est, 90)).toBeLessThan(-0.5);
    expect(versantDe(geo, ouest, 90)).toBeGreaterThan(0.5);
    expect(versantDe(geo, ouest, 270)).toBeLessThan(-0.5);
    expect(versantDe(chaine(25), est, 90)).toBe(0);
  });

  it("un sentier passe à gué la rivière qu'il coupe, pas celle du bourg d'où il part", () => {
    const geo = geometrie(carteAuClimat());
    const [a, b] = geo.sites;
    const lien = { from: a!.id, to: b!.id, kind: "trail" as const, km: 60 };
    const autre = geo.sites.find((s) => s.id === "b-3")!;
    const milieu = climatDe(geo, { x: (a!.x + b!.x) / 2, y: (a!.y + b!.y) / 2 });
    const bout = climatDe(geo, a!)!.cellule;
    expect(guesDuLien({ ...geo, rivers: [] }, lien)).toEqual([]);
    expect(guesDuLien({ ...geo, rivers: [{ cells: [bout, milieu!.cellule], width: 1 }] as unknown as MapGeometryBlockData["rivers"] }, lien)).toEqual([]);
    // Du nord-ouest (b-1) au sud-est (b-3), à vol d'oiseau, on passe par la cellule du milieu.
    const biais = { ...lien, to: autre.id };
    const passees = new Set(Array.from({ length: 21 }, (_, k) => climatDe(geo, { x: a!.x + ((autre.x - a!.x) * k) / 20, y: a!.y + ((autre.y - a!.y) * k) / 20 })!.cellule));
    const entre = [...passees].find((c) => c !== bout && c !== climatDe(geo, autre)!.cellule)!;
    const gues = guesDuLien({ ...geo, routes: [], rivers: [{ cells: [entre], width: 1 }] as unknown as MapGeometryBlockData["rivers"] }, biais);
    expect(gues).toHaveLength(1);
    expect(gues[0]).toBeGreaterThan(0);
    expect(gues[0]).toBeLessThan(60);
  });
});
