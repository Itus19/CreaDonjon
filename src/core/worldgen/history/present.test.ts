import { describe, expect, it } from "vitest";
import type { HistorySummary } from "../../schemas/blocks/historySummary";
import { capitaleDuMaitre, facteurDeFamine, presentDe } from "./present";

function resume(present: HistorySummary["present"]): HistorySummary {
  return {
    __v: 1,
    startYear: 0,
    presentYear: 1000,
    climate: { globalAnomalyC: -0.5, centuryTrendC: -0.2 },
    towns: [["v1", 10, [[10, "e1"]], 5000, 900, null, null, [], [["humains", 0.7], ["nains", 0.3]]]],
    states: [],
    ruins: [],
    grudges: [],
    ...(present ? { present } : {}),
  };
}

const presentFamine: HistorySummary["present"] = {
  towns: [["v1", [997, null, 0.5, "famine:997:r1"], null, 120]],
  states: [["e1", 0.4, "war:995:e1+e2"]],
  regions: [["r1", -0.3, 1]],
};

describe("presentDe", () => {
  it("lit la famine, la guerre du maître, les peuples et le climat de la région", () => {
    const p = presentDe("v1", resume(presentFamine), "r1");
    expect(p).toMatchObject({
      famine: { depuis: 997, fin: null, force: 0.5, source: "famine:997:r1" },
      refugies: 120,
      stabilite: 0.4,
      guerre: "war:995:e1+e2",
      peuples: [["humains", 0.7], ["nains", 0.3]],
      secheresse: true,
    });
    expect(p?.ecartClimatC).toBeCloseTo(-0.8);
  });

  it("rend null pour un monde sans histoire ou un résumé d'avant ce ticket", () => {
    expect(presentDe("v1", undefined)).toBeNull();
    expect(presentDe("v1", resume(undefined))).toBeNull();
  });
});

describe("facteurDeFamine", () => {
  const force = (f: number, fin: number | null = null) => presentDe("v1", resume({ towns: [["v1", [990, fin, f, "f"], null, 0]], states: [], regions: [] }));

  it("une famine en cours renchérit la nourriture de 1 + force, bornée de 1,15 à 2", () => {
    expect(facteurDeFamine(presentDe("v1", resume(presentFamine), "r1"))).toBeCloseTo(1.5);
    expect(facteurDeFamine(force(0.05))).toBeCloseTo(1.15);
    expect(facteurDeFamine(force(1))).toBe(2);
  });

  it("une famine finie depuis moins de deux ans pèse la moitié", () => {
    expect(facteurDeFamine(force(0.05, 999))).toBeCloseTo(1.075);
  });

  it("sans histoire, rien ne bouge", () => {
    expect(facteurDeFamine(null)).toBe(1);
  });
});

describe("les occupants suivent les peuples de la ville (V3.2-195)", () => {
  it("une ville à 70 % et 30 % tire ses clients dans ces proportions sur mille tirages, à 5 points près", async () => {
    const { materializeOccupants } = await import("../occupants");
    const { partsDePeuples } = await import("../toWorldExport");
    const p = presentDe("v1", resume(presentFamine), "r1");
    const ville = {
      __v: 1 as const,
      seed: 42,
      population: 20_000,
      zone: "ville" as const,
      wealth: "correcte" as const,
      biome: "temperate_deciduous_forest" as const,
      peoples: partsDePeuples(p?.peuples ?? []),
      trades: [],
    };
    expect(ville.peoples).toEqual([{ key: "humains", share: 700 }, { key: "nains", share: 300 }]);
    const tires: string[] = [];
    for (let day = 0; tires.length < 1000; day++) {
      for (let hour = 0; hour < 24 && tires.length < 1000; hour++) {
        for (const o of materializeOccupants(ville, { key: `taverne-${day}`, type: "tavern" }, { day, hour })) if (o.people) tires.push(o.people);
      }
    }
    const humains = tires.filter((x) => x === "humains").length / tires.length;
    expect(Math.abs(humains - 0.7)).toBeLessThanOrEqual(0.05);
  });

  it("sans histoire, la ville garde ses peuples (aucun)", async () => {
    const { partsDePeuples } = await import("../toWorldExport");
    expect(partsDePeuples(presentDe("v1", undefined)?.peuples ?? [])).toEqual([]);
  });
});

describe("la météo suit le climat du présent (V3.2-195)", () => {
  it("un monde sorti d'un siècle froid a des températures plus basses à saison égale", async () => {
    const { climateOf, DEFAULT_WORLD_CLIMATE } = await import("../../weather/climate");
    const { weatherAt } = await import("../../weather/weather");
    const { worldToExport } = await import("../toWorldExport");
    const { MONDE_ESSAI } = await import("./mondeEssai");
    const { simulateHistory } = await import("./simulate");
    const chronicle = simulateHistory(MONDE_ESSAI, { years: 300 });
    // Le siècle froid : on force l'écart du présent, le reste vient de la simulation.
    const froid = { ...chronicle, summary: { ...chronicle.summary!, climate: { globalAnomalyC: -1.2, centuryTrendC: -0.9 } } };
    const site = (c: typeof chronicle | null) => {
      const exp = worldToExport(MONDE_ESSAI, { name: "Essai", chronicle: c });
      const bloc = exp.blocks.find((b) => b.blockType === "generated_world");
      const world = (bloc?.data as { world: typeof MONDE_ESSAI }).world;
      return world.sites[0]!.settlement;
    };
    const avant = climateOf(site(null), DEFAULT_WORLD_CLIMATE);
    const apres = climateOf(site(froid), DEFAULT_WORLD_CLIMATE);
    expect(apres.meanTempC).toBeLessThan(avant.meanTempC - 0.5);
    for (const day of [10, 100, 200]) {
      const w = (climate: typeof avant) => weatherAt({ climate, phase: 0.25, absoluteDay: day, hour: 12, seed: 7 }).temperatureC;
      expect(w(apres)).toBeLessThanOrEqual(w(avant));
    }
  });

  it("une sécheresse assèche l'air ; sans histoire, le climat est celui d'avant", async () => {
    const { climateOf, DEFAULT_WORLD_CLIMATE, DROUGHT_HUMIDITY } = await import("../../weather/climate");
    const base = { biome: "grassland" as const, climate: { precipitation: 50 } };
    expect(climateOf({ ...base, climate: { precipitation: 50, drought: true } }, DEFAULT_WORLD_CLIMATE).humidity).toBe(50 * DROUGHT_HUMIDITY);
    expect(climateOf(base, DEFAULT_WORLD_CLIMATE)).toEqual(climateOf({ ...base, climate: { precipitation: 50 } }, DEFAULT_WORLD_CLIMATE));
  });
});

describe("capitaleDuMaitre — V4-325", () => {
  it("l'État qui tient la ville et sa capitale d'aujourd'hui ; rien hors d'un État vivant", () => {
    const r = { ...resume(undefined), states: [["e1", "Valmont", 5, null, null, [[5, "v0"], [400, "v2"]], [null, 0], []]] } as HistorySummary;
    expect(capitaleDuMaitre(r, "v1")).toEqual({ stateId: "e1", capitalSiteId: "v2" });
    expect(capitaleDuMaitre(r, "inconnue")).toBeNull();
    const mort = { ...r, states: [["e1", "Valmont", 5, 900, "conquest", [[5, "v0"]], [null, 0], []]] } as HistorySummary;
    expect(capitaleDuMaitre(mort, "v1")).toBeNull();
    expect(capitaleDuMaitre(null, "v1")).toBeNull();
  });
});
