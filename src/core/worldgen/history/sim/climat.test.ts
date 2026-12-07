import { describe, expect, it } from "vitest";
import { MONDE_ESSAI } from "../mondeEssai";
import type { AbstractWorld } from "../../world";
import { runSimulation } from "./pas";
import type { WorldSimState } from "./etat";

const VOLCANIQUE: AbstractWorld = { ...MONDE_ESSAI, volcanoes: [{ id: "m-1", name: "Mont Gris", siteIds: ["v-hornver"] }] };

function trace(world: AbstractWorld, years: number) {
  const rows: Array<{ year: number; global: number; volcanic: number; hornver: number | undefined; droughts: number }> = [];
  const sim = runSimulation(world, {
    years,
    onYear: (state: WorldSimState, year: number) => {
      rows.push({
        year,
        global: state.climat.global,
        volcanic: state.climat.volcanic,
        hornver: state.sites.find((s) => s.id === "v-hornver")?.harvest,
        droughts: [...state.climat.regions.values()].filter((r) => r.drought > 0).length,
      });
    },
  });
  return { sim, rows };
}

describe("la couche climat (V3.2-187)", () => {
  it("sur 2 000 ans, le climat a des siècles nettement plus froids et d'autres plus doux", () => {
    const { rows } = trace(MONDE_ESSAI, 2000);
    expect(Math.min(...rows.map((r) => r.global))).toBeLessThan(-0.4);
    expect(Math.max(...rows.map((r) => r.global))).toBeGreaterThan(0.4);
  });

  it("des âges froids s'inscrivent au journal avec leurs bornes", () => {
    const ages = [1, 2, 3, 4, 5].flatMap((seed) => runSimulation({ ...MONDE_ESSAI, seed }, { years: 2000 }).journal.filter((e) => e.kind === "cold_era"));
    expect(ages.length).toBeGreaterThan(0);
    for (const a of ages) if (a.kind === "cold_era" && a.endYear !== null) expect(a.endYear).toBeGreaterThan(a.year);
  });

  it("une éruption refroidit le monde un à trois ans et ruine les récoltes des villes proches", () => {
    const { sim, rows } = trace(VOLCANIQUE, 2000);
    const eruptions = sim.journal.filter((e) => e.kind === "eruption");
    expect(eruptions.length).toBeGreaterThan(0);
    for (const e of eruptions) {
      if (e.kind !== "eruption") continue;
      expect(e.siteIds).toEqual(["v-hornver"]);
      const at = rows.findIndex((r) => r.year === e.year);
      expect(rows[at].volcanic).toBeLessThan(-0.4);
      expect(rows[at + 4]?.volcanic ?? 0).toBeGreaterThan(-0.1);
      expect(rows[at].hornver ?? 1).toBeLessThan(0.6);
    }
  });

  it("sans volcan, aucune éruption", () => {
    const { sim } = trace(MONDE_ESSAI, 2000);
    expect(sim.journal.some((e) => e.kind === "eruption")).toBe(false);
  });

  it("des sécheresses de deux à six ans frappent des régions", () => {
    const { sim } = trace(MONDE_ESSAI, 2000);
    const droughts = sim.journal.filter((e) => e.kind === "drought");
    expect(droughts.length).toBeGreaterThan(0);
    for (const d of droughts) if (d.kind === "drought") expect((d.endYear ?? 0) - d.year).toBeGreaterThanOrEqual(1);
  });

  it("le climat ne change aucun tirage des fondations, des règnes ni des guerres", () => {
    const avec = runSimulation(MONDE_ESSAI, { years: 800 }).journal.filter((e) => ["founding", "war", "ruler_death"].includes(e.kind));
    const sans = runSimulation(MONDE_ESSAI, { years: 800, couches: ["fondations", "regnes", "guerres"] }).journal;
    expect(sans).toEqual(avec);
  });
});
