import { describe, expect, it } from "vitest";
import type { AbstractWorld, WorldSite } from "../../world";
import { MONDE_ESSAI } from "../mondeEssai";
import { simulateHistory } from "../simulate";
import { indexerMonde } from "./monde";
import { runSimulation } from "./pas";
import { cibleDeStabilite, nomDEtatDuPasse, planPolitique } from "./politique";
import { planPopulation } from "./population";

const site = (id: string, population: number, stateId: string | null): WorldSite => ({
  id,
  name: id === "o" ? "Orvande" : `Ville ${id}`,
  stateId,
  cultureId: null,
  notable: true,
  settlement: { __v: 1, seed: 1, population, zone: "ville", wealth: "correcte", biome: "grassland", peoples: [], trades: [] },
});

/**
 * Une chaîne a — b — c — d — o — e : A, capitale de l'État S, et O, grande
 * ville libre à quatre liens d'elle ; toutes existent au départ d'un monde de
 * 300 ans (plus de 8 600 âmes).
 */
const CHAINE: AbstractWorld = {
  __v: 1,
  seed: 9,
  presentYear: 2000,
  cultures: [],
  states: [{ id: "s", name: "Sornelle", cultureId: null, capitalSiteId: "a" }],
  sites: [site("a", 40_000, "s"), site("b", 20_000, "s"), site("c", 15_000, null), site("d", 12_000, null), site("o", 30_000, null), site("e", 10_000, null)],
  links: [
    ["a", "b"],
    ["b", "c"],
    ["c", "d"],
    ["d", "o"],
    ["o", "e"],
  ].map(([a, b]) => ({ a, b, distanceKm: 40, kind: "road" as const })),
  anchors: [],
};

const plan = (world: AbstractWorld, years: number) => {
  const monde = indexerMonde(world);
  return { monde, plan: planPolitique(world, monde, years, planPopulation(world, monde, years)) };
};

describe("qui existe au départ", () => {
  it("à 300 ans, tout État de la carte dont la capitale existe est ancien", () => {
    expect(plan(CHAINE, 300).plan.ancien).toEqual([true]);
  });

  it("à 2 000 ans, un État de la carte n'est ancien qu'une fois sur quatre environ", () => {
    // Des capitales assez grandes pour exister au départ d'un monde de 2 000 ans.
    const grand: AbstractWorld = { ...CHAINE, sites: CHAINE.sites.map((s) => (s.id === "a" ? site("a", 5_000_000, "s") : s)) };
    let anciens = 0;
    for (let k = 0; k < 60; k++) anciens += plan({ ...grand, seed: 100 + k }, 2_000).plan.ancien[0] ? 1 : 0;
    expect(anciens).toBeGreaterThan(5);
    expect(anciens).toBeLessThan(28);
  });

  it("fonde un État du passé dans la plus grande ville libre loin de toute capitale ; il prend les villes libres plus proches de lui", () => {
    const { monde, plan: p } = plan(CHAINE, 300);
    expect(p.passes).toEqual([{ id: "x-1700-o", name: expect.stringMatching(/^(Marche|Royaume) d'Orvande$/), cultureId: null, capitalSiteId: "o" }]);
    const maitre = (id: string) => p.maitre[monde.siteIds.indexOf(id)];
    expect(maitre("o")).toBe(1);
    expect(maitre("e")).toBe(1);
    expect(maitre("d")).toBe(1);
    expect(maitre("a")).toBe(0);
    // C est plus près de la capitale de S : elle reste libre (S ne tient que ses villes de la carte).
    expect(maitre("c")).toBe(-1);
  });

  it("nomme un État du passé d'après la taille de sa capitale", () => {
    expect(nomDEtatDuPasse("Vikken", 3_000)).toBe("Cité de Vikken");
    expect(nomDEtatDuPasse("Austing", 12_000)).toBe("Marche d'Austing");
    expect(nomDEtatDuPasse("Hornver", 50_000)).toBe("Royaume d'Hornver");
    expect(nomDEtatDuPasse("Tarse", 200_000)).toBe("Empire de Tarse");
  });

  it("la chronique nomme les États du passé", () => {
    const chronique = simulateHistory(CHAINE, { years: 300 });
    // V4-40 : la terre, et non la carte, dit quelle ville libre était la plus grande en 1700.
    expect(chronique.pastStates).toEqual([expect.objectContaining({ id: "x-1700-e", name: expect.stringMatching(/^(Marche|Royaume) d(e |').+$/), cultureId: null, capitalSiteId: "e", foundedYear: 1700, endYear: expect.any(Number) })]);
  });
});

describe("la stabilité", () => {
  const base = { paix: true, richesse: 1, famine: 0, malades: 0, defaite: false, anneesDeDette: 0, autrePeuple: 0, loin: 0, usurpation: false };

  it("vaut 0,8 en paix et sans souci, 0,7 sans dix ans de paix", () => {
    expect(cibleDeStabilite(base)).toEqual({ cible: expect.closeTo(0.8, 9), cause: null });
    expect(cibleDeStabilite({ ...base, paix: false }).cible).toBeCloseTo(0.7);
  });

  it("baisse avec la famine, la dette, les peuples mêlés ; le terme le plus lourd est la cause", () => {
    expect(cibleDeStabilite({ ...base, famine: 1 })).toEqual({ cible: expect.closeTo(0.65, 9), cause: "famine" });
    expect(cibleDeStabilite({ ...base, famine: 0.5, anneesDeDette: 5 })).toEqual({ cible: expect.closeTo(0.575, 9), cause: "dette" });
    // V4-232 : la dette pèse au plus 0,2, si longue soit-elle.
    expect(cibleDeStabilite({ ...base, anneesDeDette: 40 })).toEqual({ cible: expect.closeTo(cibleDeStabilite(base).cible - 0.2, 9), cause: "dette" });
    expect(cibleDeStabilite({ ...base, autrePeuple: 1, loin: 1, anneesDeDette: 30, famine: 1, malades: 2 }).cible).toBe(0);
  });
});

describe("les maîtres et les relations", () => {
  it("la mémoire de chaque ville finit par son maître du moment, en ordre de dates", () => {
    const { state } = runSimulation(MONDE_ESSAI, { years: 2_000 });
    state.politique.maitres.forEach((memoire, i) => {
      for (let k = 1; k < memoire.length; k++) expect(memoire[k][0]).toBeGreaterThanOrEqual(memoire[k - 1][0]);
      expect(memoire.at(-1)?.[1] ?? -1, state.sites[i].id).toBe(state.politique.maitre[i]);
    });
  });

  it("une guerre met la relation à −1, la paix à −0,5, puis elle remonte avec le commerce", () => {
    const world: AbstractWorld = {
      ...CHAINE,
      states: [...CHAINE.states, { id: "t", name: "Tardieu", cultureId: null, capitalSiteId: "c" }],
      sites: CHAINE.sites.map((s) => (s.id === "c" ? { ...s, stateId: "t" } : s)),
      anchors: [{ type: "war", id: "w", name: "La Guerre du Gué", startYear: 1800, endYear: 1810, attackers: ["s"], defenders: ["t"] }],
    };
    const relations = new Map<number, number>();
    runSimulation(world, { years: 300, couches: ["climat", "catastrophes", "recoltes", "population", "economie", "politique", "regnes"], onYear: (s, y) => relations.set(y, s.politique.relation[0][1]) });
    expect(relations.get(1805)).toBe(-1);
    expect(relations.get(1811)).toBe(-0.5);
    expect(relations.get(1900) ?? -1).toBeGreaterThan(-0.2);
  });
});
