import { describe, expect, it } from "vitest";
import { MONDE_ESSAI } from "../mondeEssai";
import type { AbstractWorld } from "../../world";
import { rngOf } from "./couches";
import { stepClimat } from "./climat";
import { initialState, type WorldSimState } from "./etat";
import { indexerMonde } from "./monde";
import { planPopulation } from "./population";
import { planPolitique } from "./politique";
import { runSimulation } from "./pas";

const VOLCANIQUE: AbstractWorld = { ...MONDE_ESSAI, volcanoes: [{ id: "m-1", name: "Mont Gris", siteIds: ["v-hornver"] }] };

/** Le monde d'essai, avec une province au nord (Hornver, Berton) : les autres villes restent seules. */
const PROVINCES: AbstractWorld = {
  ...MONDE_ESSAI,
  regions: [{ id: "p-nord", name: "Nordmarche" }],
  sites: MONDE_ESSAI.sites.map((s) => (s.id === "v-hornver" || s.id === "v-berton" ? { ...s, regionId: "p-nord" } : s)),
};

function trace(world: AbstractWorld, years: number) {
  const hornver = indexerMonde(world).siteIds.indexOf("v-hornver");
  const rows: Array<{ year: number; global: number; volcanique: number; recolte: number }> = [];
  const sim = runSimulation(world, {
    years,
    onYear: (state: WorldSimState, year: number) => {
      rows.push({ year, global: state.climat.global, volcanique: state.climat.volcanique, recolte: state.recoltes.indice[hornver] });
    },
  });
  return { sim, rows };
}

describe("la couche climat (V3.2-187)", () => {
  it("sur 2 000 ans, l'écart global a un creux et un sommet marqués", () => {
    const { rows } = trace(MONDE_ESSAI, 2000);
    expect(Math.min(...rows.map((r) => r.global))).toBeLessThan(-0.7);
    expect(Math.max(...rows.map((r) => r.global))).toBeGreaterThan(0.7);
  });

  it("sur dix graines, au moins huit ont un âge froid ou doux à 2 000 ans, de 40 ans au moins", () => {
    let avecUnAge = 0;
    for (let k = 0; k < 10; k++) {
      const eres = runSimulation({ ...MONDE_ESSAI, seed: 1000 + k * 7919 }, { years: 2000 }).journal.filter((e) => e.kind === "climate_era");
      if (eres.length > 0) avecUnAge += 1;
      for (const e of eres) if (e.kind === "climate_era") expect((e.endYear ?? MONDE_ESSAI.presentYear) - e.year).toBeGreaterThanOrEqual(39);
    }
    expect(avecUnAge).toBeGreaterThanOrEqual(8);
  });

  it("le premier siècle n'est pas toujours neutre : l'écart lent part de sa loi d'équilibre", () => {
    const departs = [1, 2, 3, 4, 5, 6].map((seed) => {
      const world = { ...MONDE_ESSAI, seed };
      const monde = indexerMonde(world);
      const plan = planPopulation(world, monde, 300);
      return initialState(world, 300, monde, plan, planPolitique(world, monde, 300, plan)).climat.lent;
    });
    expect(Math.max(...departs.map(Math.abs))).toBeGreaterThan(0.2);
  });

  it("une éruption refroidit le monde un à trois ans et fait chuter les récoltes alentour", () => {
    const { sim, rows } = trace(VOLCANIQUE, 2000);
    const eruptions = sim.journal.filter((e) => e.kind === "eruption");
    expect(eruptions.length).toBeGreaterThan(0);
    for (const e of eruptions) {
      if (e.kind !== "eruption") continue;
      const at = rows.findIndex((r) => r.year === e.year);
      expect(rows[at].volcanique).toBeLessThan(-0.5);
      expect(rows[at + 3]?.volcanique ?? 0).toBeGreaterThan(-0.2);
      if (e.siteIds.includes("v-hornver")) expect(rows[at].recolte).toBeLessThan(0.5);
    }
  });

  it("sans volcan, jamais d'éruption", () => {
    expect(runSimulation(MONDE_ESSAI, { years: 2000 }).journal.some((e) => e.kind === "eruption")).toBe(false);
  });

  it("une sécheresse de province s'écrit une fois, à sa fin, de deux à trois ans ; celle d'une ville seule ne s'écrit pas", () => {
    const { journal } = runSimulation(PROVINCES, { years: 2000 });
    const secheresses = journal.filter((e) => e.kind === "drought");
    expect(secheresses.length).toBeGreaterThan(10);
    for (const d of secheresses) {
      if (d.kind !== "drought") continue;
      expect(d.regionId).toBe("p-nord");
      if (d.endYear !== null) expect(d.endYear - d.year).toBeGreaterThanOrEqual(1);
    }
    const debuts = secheresses.map((d) => d.year);
    expect(new Set(debuts).size).toBe(debuts.length);
  });

  it("le climat se tire d'avance : une année déjà tirée ne l'est pas deux fois", () => {
    const monde = indexerMonde(MONDE_ESSAI);
    const plan = planPopulation(MONDE_ESSAI, monde, 300);
    const state = initialState(MONDE_ESSAI, 300, monde, plan, planPolitique(MONDE_ESSAI, monde, 300, plan));
    const year = state.startYear;
    stepClimat(state, year, rngOf(MONDE_ESSAI.seed, "climat", year), monde, () => {});
    const apres = structuredClone(state.climat);
    stepClimat(state, year, rngOf(MONDE_ESSAI.seed, "climat", year), monde, () => {});
    expect(state.climat).toEqual(apres);
    expect(state.climat.annee).toBe(year);
  });

  it("les autres couches ne changent aucun tirage du climat", () => {
    const serie = (couches?: Parameters<typeof runSimulation>[1]["couches"]) => runSimulation(MONDE_ESSAI, { years: 800, ...(couches ? { couches } : {}) }).state.climat.series;
    expect(serie(["climat"])).toEqual(serie());
  });

  it("l'état du climat et des récoltes se sérialise tel quel", () => {
    const { state } = runSimulation(VOLCANIQUE, { years: 300 });
    expect(JSON.parse(JSON.stringify({ climat: state.climat, recoltes: state.recoltes }))).toEqual({ climat: state.climat, recoltes: state.recoltes });
  });
});
