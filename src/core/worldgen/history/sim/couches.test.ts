import { describe, expect, it } from "vitest";
import { graineDeLAnnee, tirage } from "./couches";

describe("tirage — les tirages par ville (V3.2-187, spec §12.4)", () => {
  it("est uniforme sur [0, 1) : dix cases à peu près également remplies", () => {
    const cases = new Array<number>(10).fill(0);
    const graine = graineDeLAnnee(42, "recoltes", 1000);
    for (let i = 0; i < 20_000; i++) {
      const u = tirage(graine, i, 0);
      expect(u).toBeGreaterThanOrEqual(0);
      expect(u).toBeLessThan(1);
      cases[Math.floor(u * 10)] += 1;
    }
    for (const n of cases) expect(Math.abs(n - 2_000)).toBeLessThan(200);
  });

  it("ne dépend que de la graine, de la ville et du rang : rien ne se décale", () => {
    const graine = graineDeLAnnee(7, "recoltes", 12);
    expect(tirage(graine, 5, 1)).toBe(tirage(graine, 5, 1));
    expect(tirage(graine, 5, 1)).not.toBe(tirage(graine, 6, 1));
    expect(tirage(graine, 5, 1)).not.toBe(tirage(graine, 5, 2));
    expect(tirage(graine, 5, 1)).not.toBe(tirage(graineDeLAnnee(7, "recoltes", 13), 5, 1));
  });

  it("deux villes voisines ne sont pas corrélées", () => {
    const graine = graineDeLAnnee(3, "recoltes", 0);
    let somme = 0;
    const n = 10_000;
    for (let i = 0; i < n; i++) somme += (tirage(graine, i, 0) - 0.5) * (tirage(graine, i + 1, 0) - 0.5);
    expect(Math.abs(somme / n)).toBeLessThan(0.005);
  });
});
