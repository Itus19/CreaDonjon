import { describe, expect, it } from "vitest";
import { zMapGeometryBlockData, type MapGeometryBlockData } from "../schemas/blocks/mapGeometry";
import { azgaarToMapGeometry } from "./azgaar/geometry";
import { azgaarToAbstractWorld, zAzgaarExport } from "./azgaar/import";
import { petiteCarteClimat, petiteCarteDessinable } from "./azgaar/petiteCarte";
import { climatDe, climatsDuLien, ETAPES_MAX, traceDuLien, ventDeLaLatitude, ventsDAzgaar } from "./climatDeLaCarte";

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
