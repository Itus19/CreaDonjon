import { describe, expect, it } from "vitest";
import { ecartDesRepartitions, repartitionMelee, repartitionsDeLaVille } from "../../traits";
import type { AbstractWorld, WorldSite } from "../../world";
import { MONDE_ESSAI } from "../mondeEssai";
import { presentDe, presentPourLaVille } from "../present";
import { zHistoryPresent, type HistorySummary } from "../../../schemas/blocks/historySummary";
import { zSettlementHistoryPresent } from "../../../schemas/blocks/settlement";
import { depuisInstantane, versInstantane } from "./instantane";
import { climatsDesPeuples, ligneesDeLaVille } from "./lignees";
import { avancerDUnAn, runSimulation, type Simulation } from "./pas";
import { presentDeLaSimulation } from "./resume";

/** Une route de quarante villes : un peuple du froid à un bout, un peuple du chaud à l'autre, et au milieu un peuple dont les villes naissent tard. */
function route(): AbstractWorld {
  const n = 40;
  const peuple = (i: number) => (i < 15 ? "c-nord" : i < 25 ? "c-milieu" : "c-sud");
  const sites: WorldSite[] = Array.from({ length: n }, (_, i) => ({
    id: `v-${String(i).padStart(2, "0")}`,
    name: `Ville ${i}`,
    stateId: null,
    cultureId: peuple(i),
    notable: false,
    regionId: `r-${Math.floor(i / 5)}`,
    settlement: { __v: 1, seed: i, population: i === 0 || i === n - 1 ? 30_000 : 1_500, zone: "bourg", wealth: "modeste", biome: "grassland", climate: { mean_temp_c: i / 2, precipitation: 50 }, peoples: [], trades: [] },
  }));
  return {
    __v: 1,
    seed: 11,
    presentYear: 1_000,
    cultures: ["c-nord", "c-milieu", "c-sud"].map((id) => ({ id, name: id })),
    states: [],
    sites,
    links: sites.slice(1).map((s, k) => ({ a: sites[k].id, b: s.id, distanceKm: 40, kind: "road" as const })),
    anchors: [],
    regions: Array.from({ length: n / 5 }, (_, r) => ({ id: `r-${r}`, name: `Région ${r}` })),
  };
}

const resumeDe = (sim: Simulation) => ({ present: presentDeLaSimulation(sim, route()), towns: [], states: [], climate: { globalAnomalyC: 0, centuryTrendC: 0 } }) as unknown as HistorySummary;
const gensDe = (sim: Simulation, id: string) => {
  const present = presentPourLaVille(presentDe(id, resumeDe(sim))!);
  return repartitionMelee(repartitionsDeLaVille({ peoples: [], history_present: zSettlementHistoryPresent.parse(present) }, { graine: 0, cle: id }));
};

describe("les lignées (V4-32)", () => {
  const sim = runSimulation(route(), { years: 1_000 });
  const p = sim.state.population;
  const K = p.nbParts;
  const part = (tableau: readonly number[], i: number, k: number) => tableau[i * K + k];
  const [milieu, nord, sud] = ["c-milieu", "c-nord", "c-sud"].map((id) => sim.monde.peupleIds.indexOf(id));

  it("les lignées d'une ville somment à 1", () => {
    sim.state.sites.forEach((_, i) => expect(p.lignees!.slice(i * K, i * K + K).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 6));
  });

  it("deux régions éloignées ont des répartitions nettement différentes, deux voisines presque les mêmes", () => {
    const loin = ecartDesRepartitions(gensDe(sim, "v-02"), gensDe(sim, "v-37"));
    expect(loin).toBeGreaterThan(0.15);
    expect(ecartDesRepartitions(gensDe(sim, "v-02"), gensDe(sim, "v-03"))).toBeLessThan(loin / 4);
  });

  it("une ville fondée par une migration garde le visage de ses colons, même quand elle se dit du peuple du pays", () => {
    // Au bord du nord, les villes du peuple du milieu ont été peuplées par des gens du nord.
    const i = sim.monde.siteIds.indexOf("v-15");
    expect(sim.monde.peuple[i]).toBe(milieu);
    expect(part(p.lignees!, i, nord)).toBeGreaterThan(0.5);
    expect(part(p.lignees!, i, nord)).toBeGreaterThan(part(p.parts, i, nord));
    expect(ecartDesRepartitions(gensDe(sim, "v-15"), gensDe(sim, "v-02"))).toBeLessThan(ecartDesRepartitions(gensDe(sim, "v-15"), gensDe(sim, "v-37")));
  });

  it("la même graine donne les mêmes lignées", () => {
    expect(runSimulation(route(), { years: 1_000 }).state.population.lignees).toEqual(p.lignees);
  });

  it("le résumé les garde en entiers, avec la graine et le climat de chaque pays", () => {
    const { ancestry } = zHistoryPresent.parse(presentDeLaSimulation(sim, route()));
    expect(ancestry!.seed).toBe(11);
    expect(ancestry!.peoples.map(([, c]) => c)).toEqual(climatsDesPeuples(sim.monde));
    expect(ancestry!.peoples[nord][1]!).toBeLessThan(ancestry!.peoples[sud][1]!);
    for (const [id, plat] of ancestry!.towns) expect(plat).toEqual(ligneesDeLaVille(p, sim.monde.siteIds.indexOf(id)).flat());
  });
});

describe("les lignées après le présent", () => {
  it("l'instantané les garde ; un instantané écrit avant les reçoit de ses peuples du jour", () => {
    const sim = runSimulation(MONDE_ESSAI, { years: 100 });
    const garde = depuisInstantane(versInstantane(sim.state));
    expect(garde.population.lignees).toHaveLength(sim.state.population.lignees!.length);
    const ancien = structuredClone(garde);
    delete ancien.population.lignees;
    const { state } = avancerDUnAn(ancien, MONDE_ESSAI, ancien.year);
    expect(state.population.lignees).toHaveLength(garde.population.parts.length);
  });
});
