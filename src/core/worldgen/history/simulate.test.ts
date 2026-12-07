import { describe, expect, it } from "vitest";
import { runSimulation } from "./sim/pas";
import { simulateHistory, type HistoryEvent } from "./simulate";
import { MONDE_ESSAI } from "./mondeEssai";
import type { AbstractWorld } from "../world";

const foundings = (events: readonly HistoryEvent[]) => events.filter((e) => e.kind === "founding");

describe("simulateHistory — couche 1", () => {
  it("rend la même chronique pour le même monde", () => {
    expect(simulateHistory(MONDE_ESSAI, { years: 300 })).toEqual(simulateHistory(MONDE_ESSAI, { years: 300 }));
  });

  it("change de chronique quand la graine du monde change", () => {
    const a = simulateHistory(MONDE_ESSAI, { years: 300 });
    const b = simulateHistory({ ...MONDE_ESSAI, seed: 7 }, { years: 300 });
    expect(b.events).not.toEqual(a.events);
  });

  it("couvre la période demandée et range les événements par année", () => {
    const c = simulateHistory(MONDE_ESSAI, { years: 300 });
    expect(c.startYear).toBe(54);
    expect(c.presentYear).toBe(354);
    const years = c.events.map((e) => e.year);
    expect(years).toEqual([...years].sort((x, y) => x - y));
    for (const y of years) {
      expect(y).toBeGreaterThanOrEqual(54);
      expect(y).toBeLessThanOrEqual(354);
    }
  });

  it("fonde chaque ville une seule fois, avant le présent", () => {
    const c = simulateHistory(MONDE_ESSAI, { years: 300 });
    const ids = foundings(c.events).map((e) => (e.kind === "founding" ? e.siteId : ""));
    expect(ids.sort()).toEqual(MONDE_ESSAI.sites.map((s) => s.id).sort());
    for (const e of foundings(c.events)) expect(e.year).toBeLessThan(354);
  });

  it("marque la fondation de chaque capitale comme naissance de son État, une seule fois (V3.2-189 : un État de la carte peut naître après certaines de ses villes)", () => {
    for (let seed = 0; seed < 30; seed++) {
      const c = simulateHistory({ ...MONDE_ESSAI, seed }, { years: 300 });
      const naissances = foundings(c.events).filter((e) => e.kind === "founding" && e.isStateFounding);
      expect(naissances.map((e) => (e.kind === "founding" ? `${e.siteId}:${e.stateId}` : "")).sort()).toEqual(["v-hornver:s-grania", "v-ostral:s-vriia"]);
    }
  });

  it("garde la guerre imposée telle quelle", () => {
    const c = simulateHistory(MONDE_ESSAI, { years: 300 });
    expect(c.events).toContainEqual({
      kind: "war",
      year: 349,
      endYear: 351,
      attackers: ["s-vriia"],
      defenders: ["s-grania"],
      name: "Guerre de la Frontière",
      imposed: true,
    });
  });

  it("V3.2-191 : n'invente des guerres qu'entre États vivants à leur date, et jamais deux à la fois entre les deux mêmes chefs", () => {
    for (let seed = 0; seed < 30; seed++) {
      const sim = runSimulation({ ...MONDE_ESSAI, seed }, { years: 600 });
      const etat = new Map(sim.state.states.map((s) => [s.id, s]));
      const wars = sim.journal.flatMap((e) => (e.kind === "war" && !e.imposed ? [e] : []));
      for (const w of wars) {
        for (const s of [...w.attackers, ...w.defenders]) {
          const e = etat.get(s);
          expect(e?.naissance ?? Infinity).toBeLessThanOrEqual(w.year);
          expect(e?.mort ?? Infinity).toBeGreaterThanOrEqual(w.endYear ?? w.year);
        }
      }
      const parPaire = new Map<string, typeof wars>();
      for (const w of wars) {
        const cle = [w.attackers[0], w.defenders[0]].sort().join("|");
        parPaire.set(cle, [...(parPaire.get(cle) ?? []), w]);
      }
      for (const liste of parPaire.values()) {
        liste.sort((x, y) => x.year - y.year);
        for (let i = 1; i < liste.length; i++) expect(liste[i].year).toBeGreaterThan(liste[i - 1].endYear ?? Infinity);
      }
    }
  });

  it("n'invente aucune guerre pour un État sans voisin", () => {
    const isole: AbstractWorld = { ...MONDE_ESSAI, links: [], anchors: [] };
    const c = simulateHistory(isole, { years: 600 });
    expect(c.events.filter((e) => e.kind === "war")).toEqual([]);
  });

  it("enchaîne les règnes de chaque État, numérotés à partir de 1, après sa fondation", () => {
    const c = simulateHistory(MONDE_ESSAI, { years: 300 });
    for (const state of MONDE_ESSAI.states) {
      const deaths = c.events.flatMap((e) => (e.kind === "ruler_death" && e.stateId === state.id ? [e] : []));
      expect(deaths.length).toBeGreaterThan(0);
      expect(deaths.map((d) => d.rulerOrdinal)).toEqual(deaths.map((_, i) => i + 1));
      for (let i = 1; i < deaths.length; i++) expect(deaths[i].year - deaths[i - 1].year).toBeGreaterThanOrEqual(5);
    }
  });

  it("fonde un État avant sa première guerre imposée, même si elle est très ancienne", () => {
    const ancienne: AbstractWorld = {
      ...MONDE_ESSAI,
      anchors: [{ ...MONDE_ESSAI.anchors[0], startYear: 60, endYear: 62 }],
    };
    const c = simulateHistory(ancienne, { years: 300 });
    const vriia = foundings(c.events).find((e) => e.kind === "founding" && e.siteId === "v-ostral");
    expect(vriia?.year).toBeLessThan(60);
  });

  it("laisse de côté une guerre imposée plus ancienne que la période simulée", () => {
    const c = simulateHistory({ ...MONDE_ESSAI, anchors: [{ ...MONDE_ESSAI.anchors[0], startYear: 10, endYear: 12 }] }, { years: 300 });
    expect(c.events.some((e) => e.kind === "war" && e.imposed)).toBe(false);
  });

  it("respecte le plafond du tamis en gardant les fondations d'États et les guerres imposées", () => {
    // Plafond 6 sur dix siècles : les incontournables et le meilleur événement de chaque siècle passent quand même.
    const c = simulateHistory(MONDE_ESSAI, { years: 1000, plafond: 6 });
    expect(c.events.length).toBeLessThanOrEqual(6 + 10 + 4);
    expect(c.dropped).toBeGreaterThan(0);
    expect(c.events.filter((e) => e.kind === "founding" && e.isStateFounding)).toHaveLength(2);
    expect(c.events.some((e) => e.kind === "war" && e.imposed)).toBe(true);
  });

  it("refuse une durée hors de 10 à 2 000 ans", () => {
    expect(() => simulateHistory(MONDE_ESSAI, { years: 5 })).toThrow(RangeError);
    expect(() => simulateHistory(MONDE_ESSAI, { years: 5000 })).toThrow(RangeError);
  });
});
