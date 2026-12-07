import { describe, expect, it } from "vitest";
import type { AbstractWorld, WorldSite } from "../../world";
import { eventId, idOf, importanceOf, plafonnerParFamille, type SimEvent } from "./journal";
import { runSimulation } from "./pas";
import { simulateHistory } from "../simulate";
import { MONDE_ESSAI } from "../mondeEssai";

/** Un monde de la taille d'Anteau (681 villes, 9 États, des provinces de cinq villes), écrit par une boucle : pour le plafond. */
function grandMonde(): AbstractWorld {
  const sites: WorldSite[] = [];
  for (let i = 0; i < 681; i++) {
    const state = i % 9;
    sites.push({
      id: `b-${i}`,
      name: `Ville ${i}`,
      stateId: i % 13 === 0 ? null : `s-${state}`,
      cultureId: null,
      notable: i < 9,
      regionId: `p-${Math.floor(i / 5)}`,
      river: i % 4 === 0,
      settlement: {
        __v: 1,
        seed: i,
        population: 200 + ((i * 7919) % 20_000),
        zone: "bourg",
        wealth: "modeste",
        biome: i % 3 === 0 ? "grassland" : "temperate_deciduous_forest",
        climate: { mean_temp_c: 2 + (i % 20), precipitation: 10 + ((i * 37) % 90) },
        peoples: [],
        trades: [],
      },
    });
  }
  for (let s = 0; s < 9; s++) sites[s] = { ...sites[s], stateId: `s-${s}` };
  return {
    __v: 1,
    seed: 936_788_045,
    presentYear: 1200,
    cultures: [],
    states: Array.from({ length: 9 }, (_, s) => ({ id: `s-${s}`, name: `État ${s}`, cultureId: null, capitalSiteId: `b-${s}` })),
    sites,
    links: sites.slice(1).map((site, k) => ({ a: sites[k].id, b: site.id, distanceKm: 30, kind: "road" as const })),
    anchors: [],
    regions: Array.from({ length: Math.ceil(681 / 5) }, (_, r) => ({ id: `p-${r}`, name: `Province ${r}` })),
  };
}

describe("le journal (V3.2-187)", () => {
  it("donne à chaque événement un identifiant stable, genre:année:sujet", () => {
    expect(eventId("famine", 120, "p-3")).toBe("famine:120:p-3");
    const a = runSimulation(MONDE_ESSAI, { years: 600 }).journal.map(idOf);
    const b = runSimulation(MONDE_ESSAI, { years: 600 }).journal.map(idOf);
    expect(a).toEqual(b);
  });

  it("partage le plafond par famille : une famille nombreuse ne chasse pas les autres", () => {
    const famine = (year: number): SimEvent => {
      const e = { kind: "famine" as const, year, endYear: year, regionId: `p-${year}`, siteIds: ["a"], severity: 1 };
      return { ...e, importance: importanceOf(e) };
    };
    const fondation = (year: number): SimEvent => {
      const e = { kind: "founding" as const, year, siteId: `v-${year}`, stateId: null, isStateFounding: false };
      return { ...e, importance: importanceOf(e) };
    };
    const journal = [...Array.from({ length: 50 }, (_, k) => famine(k)), ...Array.from({ length: 50 }, (_, k) => fondation(k))];
    const gardes = plafonnerParFamille(journal, 20).map((i) => journal[i].kind);
    expect(gardes.filter((k) => k === "founding")).toHaveLength(10);
    expect(gardes.filter((k) => k === "famine")).toHaveLength(10);
    // Une famille qui n'use pas sa part la laisse aux autres.
    const peu = [...journal.slice(0, 3), ...journal.slice(50)];
    expect(plafonnerParFamille(peu, 20).filter((i) => peu[i].kind === "founding")).toHaveLength(17);
  });

  it("une famine ne passe jamais pour un fait imposé", () => {
    expect(importanceOf({ kind: "famine", year: 1, endYear: 30, regionId: "p", siteIds: Array.from({ length: 50 }, (_, k) => `v-${k}`), severity: 1 })).toBeLessThan(10);
  });

  it("sur un monde de la taille d'Anteau, la chronique plafonnée à 300 ans garde au moins 60 fondations", () => {
    const chronique = simulateHistory(grandMonde(), { years: 300 });
    expect(chronique.events).toHaveLength(500);
    expect(chronique.events.filter((e) => e.kind === "founding").length).toBeGreaterThanOrEqual(60);
    expect(chronique.events.some((e) => e.kind === "famine")).toBe(true);
  });
});
