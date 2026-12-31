import { describe, expect, it } from "vitest";
import { altitudeDuTroncon } from "../rules/milieu";
import { contreeDuTroncon } from "../nature/pays";
import { MONDE_ESSAI } from "../worldgen/history/mondeEssai";
import { climatDeLEtape, etapeDuTroncon, etapesInverses, type EtapeDuTroncon } from "./etapes";
import { zTronconDeVoyage, type TronconDeVoyage } from "./etat";
import { cielDeLaRoute, type Voyage } from "./route";

const etape = (km: number, mean_temp_c: number, elevation_m: number): EtapeDuTroncon => ({ km, biome: "taiga", climate: { mean_temp_c, precipitation: 50, latitude: 48, elevation_m, coastal: false } });
const [a, b] = MONDE_ESSAI.sites;
const troncon: TronconDeVoyage = {
  from: a.id,
  to: b.id,
  toName: b.name,
  kind: "road",
  km: 60,
  terrain: "mountain",
  rythme: "normal",
  kmh: 5,
  ciel: { from: { biome: "grassland", climate: { mean_temp_c: 12, elevation_m: 100, anomaly_c: -1, drought: true }, seed: 1 }, to: { biome: "grassland", climate: { mean_temp_c: 11, elevation_m: 200 }, seed: 2 } },
  etapes: [etape(0, 12, 100), etape(20, 1, 2_600), etape(45, 10, 200)],
};
const voyage = (t: TronconDeVoyage, kmFaits: number) => ({ troncons: [t], index: 0, kmFaits }) as unknown as Voyage;

describe("les pays traversés (V5-9)", () => {
  it("se gardent dans la scène", () => {
    expect(zTronconDeVoyage.parse(troncon).etapes).toEqual(troncon.etapes);
  });

  it("disent l'endroit où l'on est", () => {
    expect([0, 19, 20, 44, 60].map((km) => etapeDuTroncon(troncon, km)?.climate.mean_temp_c)).toEqual([12, 12, 1, 1, 10]);
  });

  it("au col, le ciel est celui du col, sous la graine et l'histoire de la ville proche", () => {
    expect(cielDeLaRoute(voyage(troncon, 25))).toEqual({ biome: "taiga", climate: { ...etape(20, 1, 2_600).climate, anomaly_c: -1, drought: true }, seed: 1 });
    expect(cielDeLaRoute(voyage(troncon, 40))?.climate).not.toHaveProperty("anomaly_c");
  });

  it("l'altitude ne compte qu'au col ; sans étapes, la plus haute des deux villes", () => {
    expect([10, 30, 50].map((km) => altitudeDuTroncon(troncon, km))).toEqual([100, 2_600, 200]);
    expect(altitudeDuTroncon({ ...troncon, etapes: undefined }, 10)).toBe(200);
  });

  it("la contrée prend le climat de l'endroit et garde la réserve de la ville", () => {
    const col = contreeDuTroncon(MONDE_ESSAI.sites, troncon, 25, 7);
    expect(col?.climat.meanTempC).toBeCloseTo(1 + ((a.settlement.climate?.anomaly_c as number | undefined) ?? 0), 5);
    expect(col?.id).toBe(a.id);
    expect(col?.biome).toBe(a.settlement.biome);
  });

  it("un voyage d'avant garde le ciel de la ville la plus proche", () => {
    const avant = { ...troncon, etapes: undefined };
    expect(cielDeLaRoute(voyage(avant, 25))).toEqual(avant.ciel!.from);
    expect(etapesInverses(avant)).toEqual({});
  });

  it("au demi-tour, les mêmes pays reviennent dans l'autre sens", () => {
    const retour = etapesInverses(troncon).etapes!;
    expect(retour.map((e) => [e.km, e.climate.mean_temp_c])).toEqual([[0, 10], [15, 1], [40, 12]]);
    for (const km of [5, 25, 55]) expect(etapeDuTroncon({ etapes: retour }, 60 - km)?.climate).toEqual(etapeDuTroncon(troncon, km)?.climate);
  });

  it("ajoute l'écart de l'histoire sans toucher au climat de la carte", () => {
    expect(climatDeLEtape(etape(0, 5, 0), undefined)).toEqual(etape(0, 5, 0).climate);
  });
});
