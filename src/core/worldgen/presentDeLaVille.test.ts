import { describe, expect, it } from "vitest";
import type { SettlementBlockData, SettlementHistoryPresent } from "../schemas/blocks/settlement";
import { initialRegime } from "./regime";
import { eventsOfWeek, facteurDuPresent, villeDEvenements } from "./events";
import { rumeursDeLHistoire, rumeursDue } from "./cityWeeks";

/** V3.2-195 (PR 2) — le régime, les événements de la semaine et les rumeurs héritent du présent de l'histoire. */

const ville: SettlementBlockData = {
  __v: 1,
  seed: 77,
  population: 12_000,
  zone: "ville",
  wealth: "correcte",
  biome: "temperate_deciduous_forest",
  peoples: [],
  trades: [],
};
const famine: SettlementHistoryPresent = {
  stability: 0.2,
  famine: { since: 997, end: null, force: 0.6, source: "famine:997:r1" },
  epidemic: null,
  refugees: 800,
  war: "war:995:e1+e2",
};

describe("le régime hérite du présent", () => {
  it("un État instable et une famine en cours abaissent stabilité et prospérité", () => {
    const avant = initialRegime(ville).equilibrium;
    const apres = initialRegime({ ...ville, history_present: famine }).equilibrium;
    expect(apres.stability).toBeLessThan(avant.stability - 40);
    expect(apres.prosperity).toBeLessThan(avant.prosperity - 20);
    expect(apres.crime).toBeGreaterThan(avant.crime);
    expect(apres.cohesion).toBeLessThan(avant.cohesion);
  });

  it("sans histoire, le régime est celui d'avant", () => {
    expect(initialRegime(ville)).toEqual(initialRegime({ ...ville }));
  });
});

describe("les événements de la semaine héritent du présent", () => {
  const regime = initialRegime(ville).equilibrium;
  const compte = (s: SettlementBlockData, key: string) => {
    let n = 0;
    for (let w = 0; w < 400; w++) n += eventsOfWeek(villeDEvenements(s), regime, w).filter((e) => e.key === key).length;
    return n;
  };

  it("une famine en cours rend la disette plus fréquente ; des réfugiés arrivent là où l'histoire en a laissé", () => {
    expect(compte({ ...ville, history_present: famine }, "disette")).toBeGreaterThan(compte(ville, "disette"));
    expect(compte({ ...ville, history_present: famine }, "refugies")).toBeGreaterThan(0);
  });

  it("sans histoire, aucun réfugié et les mêmes événements qu'avant", () => {
    expect(compte(ville, "refugies")).toBe(0);
    expect(facteurDuPresent("disette", undefined)).toBe(1);
    const sans = { seed: ville.seed, population: ville.population, zone: ville.zone };
    for (const w of [0, 13, 99]) expect(eventsOfWeek(villeDEvenements(ville), regime, w)).toEqual(eventsOfWeek(sans, regime, w));
  });
});

describe("V4-44 : le trône d'à côté fait parler", () => {
  it("une crise ou une régence proche arrive en rumeur, avec sa source ; un trône tranquille n'en fait aucune", () => {
    const edges = [{ source_entity_id: "a", target_entity_id: "b" }];
    const rumeurs = (trouble?: { kind: "regency" | "crisis"; since: number; reason: null; source: string }) =>
      rumeursDeLHistoire({
        sources: [{ cityId: "b", name: "Brume", settlement: { ...ville, history_present: { stability: 0.6, famine: null, epidemic: null, refugees: 0, war: null, throne: { law: "election", heirs: "all", ...(trouble ? { trouble } : {}) } } }, regime: null }],
        hereId: "a",
        edges,
        toWeek: 5,
      });
    expect(rumeurs()).toEqual([]);
    expect(rumeurs({ kind: "crisis", since: 998, reason: null, source: "succession:998:e1:crisis" })).toMatchObject([{ source: "succession:998:e1:crisis", phrase: expect.stringContaining("disputé") }]);
    expect(rumeurs({ kind: "regency", since: 998, reason: null, source: "x" })[0]!.phrase).toMatch(/régence/);
  });
});

describe("les rumeurs du présent de l'histoire", () => {
  // Une chaîne de lieux : a - b - c - d - e - f - g - h (sauts de a : 1, 2, 3…).
  const noms = ["a", "b", "c", "d", "e", "f", "g", "h"];
  const edges = noms.slice(1).map((n, i) => ({ source_entity_id: n, target_entity_id: noms[i]! }));
  const source = (cityId: string, h?: SettlementHistoryPresent) => ({ cityId, name: cityId.toUpperCase(), settlement: { ...ville, ...(h ? { history_present: h } : {}) }, regime: null });

  it("une famine proche devient une rumeur avec sa source ; la ville la plus proche la raconte, une seule fois", () => {
    const r = rumeursDeLHistoire({ sources: [source("d", famine), source("b", famine)], hereId: "a", edges, toWeek: 5 });
    const f = r.find((x) => x.source === "famine:997:r1");
    expect(f).toMatchObject({ cityId: "b", id: "rumeur-famine:997:r1" });
    expect(f?.phrase).toContain("depuis l'an 997");
    expect(r.filter((x) => x.source === "famine:997:r1")).toHaveLength(1);
  });

  it("une guerre lointaine arrive déformée, puis plus du tout ; une famine lointaine n'arrive pas", () => {
    const loin = rumeursDeLHistoire({ sources: [source("f", famine)], hereId: "a", edges, toWeek: 10 });
    expect(loin.map((x) => x.source)).toEqual(["war:995:e1+e2"]);
    expect(loin[0]?.phrase).toContain("sans savoir dire où");
    const horsDePortee = rumeursDeLHistoire({ sources: [source("h", famine)], hereId: "a", edges: edges.slice(0, 6), toWeek: 10 });
    expect(horsDePortee).toEqual([]);
  });

  it("attend le délai de la distance, et rien sans présent d'histoire", () => {
    expect(rumeursDeLHistoire({ sources: [source("d", famine)], hereId: "a", edges, toWeek: 1 })).toEqual([]);
    expect(rumeursDue({ sources: [source("b")], hereId: "a", edges, fromWeek: 0, toWeek: 4 }).some((x) => x.source)).toBe(false);
  });
});
