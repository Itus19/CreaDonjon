import { describe, expect, it } from "vitest";
import { eventId, idOf, importanceOf } from "./journal";
import { runSimulation } from "./pas";
import { MONDE_ESSAI } from "../mondeEssai";

describe("le journal (V3.2-187)", () => {
  it("donne à chaque événement un identifiant stable, genre:année:sujet", () => {
    expect(eventId("famine", 120, "p-3")).toBe("famine:120:p-3");
    const a = runSimulation(MONDE_ESSAI, { years: 600 }).journal.map(idOf);
    const b = runSimulation(MONDE_ESSAI, { years: 600 }).journal.map(idOf);
    expect(a).toEqual(b);
  });

  it("une famine ne passe jamais pour un fait imposé", () => {
    expect(importanceOf({ kind: "famine", year: 1, endYear: 30, regionId: "p", siteIds: Array.from({ length: 50 }, (_, k) => `v-${k}`), severity: 1 })).toBeLessThan(10);
  });

  it("calcule l'importance à partir de chiffres : morts, villes, rang, durée, rupture (V3.2-193)", () => {
    const ctx = { presentYear: 1000, population: () => 10_000, estCapitale: (id: string) => id === "cap", estCite: (id: string) => id === "cite", etatDeLaCarte: (id: string) => id === "s-0" };
    // Une épidémie de 9 999 morts, dix villes, trois ans : 4 + 2 + 0 + 0,6.
    const epidemie = { kind: "epidemic" as const, year: 10, endYear: 13, originSiteId: "a", siteIds: ["a"], siteCount: 10, deaths: 9_999 };
    expect(importanceOf(epidemie, ctx)).toBeCloseTo(6.6);
    // Une ville prise à un État de la carte : rang 2, une ville 0,2, rupture 2.
    expect(importanceOf({ kind: "town_taken", year: 5, siteId: "b", fromStateId: "s-0", toStateId: "x" }, ctx)).toBeCloseTo(4.2);
    // Une cité qui brûle : rang 1.
    expect(importanceOf({ kind: "fire", year: 5, siteId: "cite", deathShare: 0, wealthLoss: 0.5 }, ctx)).toBeCloseTo(1.2);
    // Une guerre imposée vaut 10, et rien ne dépasse 10.
    expect(importanceOf({ kind: "war", year: 1, endYear: 3, attackers: ["s-0"], defenders: ["x"], name: "G", imposed: true }, ctx)).toBe(10);
    expect(importanceOf({ ...epidemie, deaths: 1e12, siteCount: 500, endYear: 900 }, ctx)).toBeLessThanOrEqual(10);
  });

});
