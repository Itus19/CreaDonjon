import { describe, expect, it } from "vitest";
import { MONDE_ESSAI } from "../mondeEssai";
import { bilanAlimentaire, harvestOf } from "./recoltes";
import { runSimulation } from "./pas";

const voisins = (pairs: Array<[string, string]>) => {
  const map = new Map<string, string[]>();
  for (const [a, b] of pairs) {
    map.set(a, [...(map.get(a) ?? []), b]);
    map.set(b, [...(map.get(b) ?? []), a]);
  }
  return map;
};

describe("la couche récoltes (V3.2-187)", () => {
  it("une année normale remplit les greniers ; le froid et la sécheresse font chuter la récolte", () => {
    const normale = harvestOf("grassland", { temp: 0, prec: 0 });
    expect(normale).toBeCloseTo(1.2, 5);
    expect(harvestOf("grassland", { temp: -2, prec: 0 })).toBeLessThan(normale);
    expect(harvestOf("grassland", { temp: 0, prec: -0.4 })).toBeLessThan(normale - 0.3);
  });

  it("le froid frappe plus fort la taïga que la prairie", () => {
    const perte = (biome: "taiga" | "grassland") => 1 - harvestOf(biome, { temp: -2, prec: 0 });
    expect(perte("taiga")).toBeGreaterThan(perte("grassland"));
  });

  it("une mauvaise récolte n'affame pas une ville qui a des réserves", () => {
    const { famines } = bilanAlimentaire(new Map([["a", 0.8]]), new Map([["a", 0.5]]), voisins([]));
    expect(famines).toEqual([]);
  });

  it("une ville sans réserves est secourue par un voisin qui a des surplus", () => {
    const { famines, stocks } = bilanAlimentaire(new Map([["a", 0], ["b", 1.4]]), new Map([["a", 0.5], ["b", 1.1]]), voisins([["a", "b"]]));
    expect(famines).toEqual([]);
    expect(stocks.get("b")).toBeLessThan(1.4);
  });

  it("une ville sans réserves ni voisin secourable connaît la famine", () => {
    const { famines, stocks } = bilanAlimentaire(new Map([["a", 0], ["b", 0]]), new Map([["a", 0.4], ["b", 0.9]]), voisins([["a", "b"]]));
    expect(famines.map((f) => f.siteId)).toEqual(["a"]);
    expect(famines[0].severity).toBeGreaterThan(0.15);
    expect(stocks.get("a")).toBe(0);
  });

  it("des famines surviennent au fil des siècles, et s'inscrivent au journal par région", () => {
    const { journal } = runSimulation(MONDE_ESSAI, { years: 2000 });
    const famines = journal.filter((e) => e.kind === "famine");
    expect(famines.length).toBeGreaterThan(0);
    for (const f of famines) if (f.kind === "famine") expect(f.siteIds.length).toBeGreaterThan(0);
  });
});
