import { describe, expect, it } from "vitest";
import { patchCountFor, planDeVille } from "./planDeVille";

/** V3.2-130 — le plan d'une ville, tiré depuis son bloc `settlement`. */

describe("planDeVille", () => {
  it("le même appel rend toujours le même plan, et deux villes diffèrent", () => {
    const a = planDeVille({ seed: 7, population: 5_000 });
    expect(planDeVille({ seed: 7, population: 5_000 })).toEqual(a);
    expect(planDeVille({ seed: 8, population: 5_000 })).not.toEqual(a);
  });

  it("une ville sans remparts n'en a pas ; une ville à remparts en a, avec tours et portes", () => {
    for (let seed = 1; seed <= 8; seed++) {
      expect(planDeVille({ seed, population: 5_000, townFeatures: { walls: false } }).wall).toBeNull();
      const murée = planDeVille({ seed, population: 5_000, townFeatures: { walls: true } });
      expect(murée.wall?.towers.length).toBeGreaterThan(0);
      expect(murée.wall?.gates.length).toBeGreaterThan(0);
    }
  });

  it("une citadelle, une place et un temple d'Azgaar se retrouvent dans le plan", () => {
    for (let seed = 1; seed <= 8; seed++) {
      const p = planDeVille({ seed, population: 600, townFeatures: { citadel: true, plaza: true, temple: true } });
      expect(p.citadel?.shape.length).toBeGreaterThan(2);
      expect(p.wards.some((w) => w.kind === "castle")).toBe(true);
      expect(p.plaza).not.toBeNull();
      expect(p.wards.some((w) => w.kind === "temple")).toBe(true);
      const sans = planDeVille({ seed, population: 30_000, townFeatures: { citadel: false, plaza: false, temple: false } });
      expect(sans.citadel).toBeNull();
      expect(sans.plaza).toBeNull();
      expect(sans.wards.some((w) => w.kind === "temple")).toBe(false);
    }
  });

  it("un port met la mer d'un côté, sans quartier de la ville dessous", () => {
    for (let seed = 1; seed <= 8; seed++) {
      const p = planDeVille({ seed, population: 5_000, townFeatures: { port: true } });
      expect(p.water.length).toBeGreaterThan(0);
      expect(planDeVille({ seed, population: 5_000, townFeatures: { port: false } }).water).toHaveLength(0);
    }
  });

  it("des taudis aux portes d'une ville murée à bidonville", () => {
    let taudisHorsLesMurs = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const p = planDeVille({ seed, population: 5_000, townFeatures: { walls: true, shanty: true } });
      taudisHorsLesMurs += p.wards.filter((w) => w.kind === "slum" && w.withinCity && !w.withinWalls).length;
      const sans = planDeVille({ seed, population: 5_000, townFeatures: { walls: true, shanty: false } });
      expect(sans.wards.some((w) => w.kind === "slum" && w.withinCity && !w.withinWalls)).toBe(false);
    }
    expect(taudisHorsLesMurs).toBeGreaterThan(0);
  });

  it("la population choisit la taille, aux paliers de TownGeneratorOS ; le plan est en mètres", () => {
    expect([450, 2_000, 4_200, 12_000, 48_739].map(patchCountFor)).toEqual([6, 10, 15, 24, 40]);
    const bourg = planDeVille({ seed: 3, population: 450 });
    const metropole = planDeVille({ seed: 3, population: 48_739 });
    expect(bourg.wards.filter((w) => w.withinCity).length).toBeLessThan(metropole.wards.filter((w) => w.withinCity).length);
    // Un bourg fait une centaine de mètres de large, une métropole près d'un kilomètre.
    expect(bourg.radius).toBeGreaterThan(40);
    expect(bourg.radius).toBeLessThan(250);
    expect(metropole.radius).toBeGreaterThan(300);
    // Le plan est une donnée simple : il passe par JSON sans rien perdre.
    expect(JSON.parse(JSON.stringify(bourg))).toEqual(bourg);
  });
});
