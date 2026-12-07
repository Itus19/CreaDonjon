import { describe, expect, it } from "vitest";
import type { AbstractWorld, WorldSite } from "../../world";
import { familleOf, idOf, importanceOf, type Cause, type SimEvent } from "./journal";
import type { HistoryEvent } from "../simulate";
import { runSimulation } from "./pas";
import { mondeDuTamis, notesDeCause, sift } from "./tamis";
import { simulateHistory } from "../simulate";
import { chronicleToTimelineEntries } from "../timeline";
import { MONDE_ESSAI } from "../mondeEssai";

/** Un monde de la taille d'Anteau (681 villes, 9 États, des provinces de cinq villes), écrit par une boucle : pour le tamis. */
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

const avecImportance = (e: HistoryEvent, cause?: Cause): SimEvent => (cause === undefined ? { ...e, importance: importanceOf(e) } : { ...e, importance: importanceOf(e), cause });

describe("le tamis (V3.2-193)", () => {
  const monde = grandMonde();
  const sim = runSimulation(monde, { years: 2_000 });
  const tamis = mondeDuTamis(monde, sim.startYear);
  const gardes = sift(sim.journal, tamis, 1_300);

  it("donne au moins une entrée à chaque siècle d'un monde de 2 000 ans, et tient le plafond", () => {
    expect(gardes.length).toBeLessThanOrEqual(1_300);
    for (let from = sim.startYear; from < monde.presentYear; from += 100) {
      expect(gardes.some((i) => sim.journal[i].year >= from && sim.journal[i].year < from + 100)).toBe(true);
    }
  });

  it("ne laisse aucune famille dépasser 30 % de la frise", () => {
    const parFamille = new Map<string, number>();
    for (const i of gardes) parFamille.set(familleOf(sim.journal[i]), (parFamille.get(familleOf(sim.journal[i])) ?? 0) + 1);
    for (const n of parFamille.values()) expect(n).toBeLessThanOrEqual(0.3 * 1_300);
  });

  it("donne trois entrées à chaque État disparu, et sa désertion à chaque ruine", () => {
    const disparus = sim.journal.flatMap((e) => (e.kind === "state_fall" ? [e.stateId] : []));
    expect(disparus.length).toBeGreaterThan(0);
    for (const id of disparus) {
      const cite = (e: SimEvent) => JSON.stringify(e).includes(`"${id}"`);
      const dansLeJournal = sim.journal.filter(cite).length;
      expect(gardes.filter((i) => cite(sim.journal[i])).length).toBeGreaterThanOrEqual(Math.min(3, dansLeJournal));
    }
  });

  it("garde les incontournables même sous un plafond de 100", () => {
    const peu = sift(sim.journal, tamis, 100);
    const gardesPeu = new Set(peu);
    sim.journal.forEach((e, i) => {
      const doit = e.kind === "state_birth" || e.kind === "state_fall" || (e.kind === "war" && e.imposed) || (e.kind === "founding" && e.isStateFounding) || e.cause?.kind === "reglement";
      if (doit) expect(gardesPeu.has(i)).toBe(true);
    });
  });

  it("ne tire aucun dé : à journal égal, frise égale", () => {
    expect(sift(sim.journal, tamis, 1_300)).toEqual(gardes);
  });

  it("rend une frise même pour un journal sans guerres", () => {
    const paisible = runSimulation(MONDE_ESSAI, { years: 800, couches: ["climat", "catastrophes", "recoltes", "population", "economie"] });
    expect(paisible.journal.some((e) => e.kind === "war" && !e.imposed)).toBe(false);
    expect(sift(paisible.journal, mondeDuTamis(MONDE_ESSAI, paisible.startYear), 1_300).length).toBeGreaterThan(0);
  });

  it("résume la cause écartée dans le texte de l'entrée", () => {
    const secheresse = avecImportance({ kind: "drought", year: 100, endYear: 102, regionId: "p", siteIds: ["a"] });
    const famine = avecImportance({ kind: "famine", year: 102, endYear: 104, regionId: "p", siteIds: ["a", "b"], severity: 1 }, { kind: "secheresse", part: 1, because: [idOf(secheresse)] });
    const journal = [secheresse, famine];
    expect(notesDeCause(journal, [1], 1_000)).toEqual({ [idOf(famine)]: "après trois ans de sécheresse" });
    // Gardée, la cause s'affiche pour elle-même : pas de note.
    expect(notesDeCause(journal, [0, 1], 1_000)).toEqual({});
  });

  it("réécrite, la même chronique ne double aucune entrée de frise", () => {
    const c = simulateHistory(monde, { years: 2_000 });
    const ids = chronicleToTimelineEntries(c, monde).map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(chronicleToTimelineEntries(simulateHistory(monde, { years: 2_000 }), monde).map((e) => e.id)).toEqual(ids);
  });
});
