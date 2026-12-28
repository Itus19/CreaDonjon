import type { HistoryEvent } from "./simulate";
import type { LoiDeSuccession } from "../succession";
import { describe, expect, it } from "vitest";
import { simulateHistory } from "./simulate";
import { rulingHouse, simulateLineages, warLosers } from "./lineages";
import { MONDE_ESSAI } from "./mondeEssai";

/** Une graine où l'histoire de test compte au moins une usurpation. */
function seedWithUsurpation(): number {
  for (let seed = 1; seed < 500; seed++) {
    const c = simulateHistory({ ...MONDE_ESSAI, seed }, { years: 300 });
    if (c.lineages.events.some((e) => e.kind === "usurpation")) return seed;
  }
  throw new Error("aucune usurpation en 500 graines");
}

describe("simulateLineages — V3.2-146", () => {
  it("même monde, même graine, même histoire ; la couche 1 ne bouge pas", () => {
    const a = simulateHistory(MONDE_ESSAI, { years: 300 });
    const b = simulateHistory(MONDE_ESSAI, { years: 300 });
    expect(a.lineages).toEqual(b.lineages);
    // Les lignées se tirent après la simulation et n'y touchent pas ; sans les trônes (V4-44), chaque royaume suit l'aînesse.
    const avant = structuredClone(a.events);
    expect(simulateLineages(MONDE_ESSAI, a)).toEqual(simulateLineages(MONDE_ESSAI, a));
    expect(a.events).toEqual(avant);
  });

  it("V4-44 : la loi décide comment une maison en remplace une autre, et une crise appelle l'usurpation", () => {
    const morts = Array.from({ length: 60 }, (_, i) => 700 + 5 * i).flatMap((year) => MONDE_ESSAI.states.map((s) => ({ kind: "ruler_death" as const, year, stateId: s.id, rulerOrdinal: (year - 695) / 5 })));
    const debuts = MONDE_ESSAI.states.map((s) => ({ kind: "founding" as const, year: 690, siteId: "x", stateId: s.id, isStateFounding: true }));
    const compte = (loi: LoiDeSuccession, crise: boolean, genre: "accession" | "usurpation") =>
      simulateLineages(MONDE_ESSAI, { presentYear: 1000, events: [...debuts, ...morts] as HistoryEvent[] }, undefined, undefined, { loi: () => loi, crise: () => crise }).events.filter((e) => e.kind === genre).length;
    expect(compte("primogeniture", false, "accession")).toBe(0);
    expect(compte("election", false, "accession")).toBeGreaterThan(2 * compte("designation", false, "accession"));
    expect(compte("primogeniture", true, "usurpation")).toBeGreaterThan(1.5 * compte("primogeniture", false, "usurpation"));
  });

  it("chaque règne a un souverain nommé, d'une maison de l'État, et un seul règne dure au présent par État", () => {
    const c = simulateHistory(MONDE_ESSAI, { years: 300 });
    for (const state of MONDE_ESSAI.states) {
      const reigns = c.lineages.rulers.filter((r) => r.stateId === state.id);
      expect(reigns.length).toBe(c.events.filter((e) => e.kind === "ruler_death" && e.stateId === state.id).length + 1);
      expect(reigns.filter((r) => r.endYear === null)).toHaveLength(1);
      for (const r of reigns) {
        expect(r.name).toMatch(/^\S+ \S+/);
        expect(c.lineages.houses.find((h) => h.id === r.houseId)?.stateId).toBe(state.id);
      }
    }
  });

  it("une usurpation change la maison au pouvoir et envoie la maison déchue en exil", () => {
    const world = { ...MONDE_ESSAI, seed: seedWithUsurpation() };
    const c = simulateHistory(world, { years: 300 });
    const u = c.lineages.events.find((e) => e.kind === "usurpation")!;
    if (u.kind !== "usurpation") throw new Error("type");
    expect(u.usurperHouseId).not.toBe(u.deposedHouseId);
    const exile = c.lineages.events.find((e) => e.kind === "exile" && e.houseId === u.deposedHouseId);
    expect(exile).toMatchObject({ year: u.year, fromStateId: u.stateId });
    const after = c.lineages.rulers.find((r) => r.stateId === u.stateId && r.startYear === u.year);
    expect(after?.houseId).toBe(u.usurperHouseId);
  });

  it("la maison au pouvoir au présent est celle du dernier souverain", () => {
    const c = simulateHistory({ ...MONDE_ESSAI, seed: seedWithUsurpation() }, { years: 300 });
    for (const state of MONDE_ESSAI.states) {
      const last = c.lineages.rulers.filter((r) => r.stateId === state.id).at(-1)!;
      expect(rulingHouse(c.lineages, state.id)).toBe(last.houseId);
    }
  });

  it("V3.2-191 : les vaincus d'une paix sont ceux que la simulation a joués ; une paix blanche n'a pas de vaincu", () => {
    const paix = { kind: "war_end" as const, year: 104, warYear: 100, attackers: ["s-vriia"], defenders: ["s-grania"], winner: "attackers" as const, siteIds: [], tribute: true, vassal: false };
    expect(warLosers(paix)).toEqual(["s-grania"]);
    expect(warLosers({ ...paix, winner: "defenders" })).toEqual(["s-vriia"]);
    expect(warLosers({ ...paix, winner: null })).toEqual([]);
  });
});
