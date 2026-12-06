import { describe, expect, it } from "vitest";
import { Model } from "./modele";
import { square } from "./polygon";

/** V3.2-130 — le modèle de ville porté de TownGeneratorOS : murailles, rues, quartiers, bâtiments. */

function resume(m: Model) {
  return {
    parcelles: m.patches.length,
    interieures: m.inner.length,
    portes: m.gates.map((g) => [Math.round(g.x * 100), Math.round(g.y * 100)]),
    quartiers: m.patches.map((p) => p.ward?.kind),
    batiments: m.patches.reduce((n, p) => n + (p.ward?.geometry.length ?? 0), 0),
  };
}

describe("le modèle de ville", () => {
  it("même graine, mêmes options : même ville", () => {
    const a = new Model({ nPatches: 15, seed: 12345 });
    const b = new Model({ nPatches: 15, seed: 12345 });
    expect(resume(a)).toEqual(resume(b));
    expect(resume(new Model({ nPatches: 15, seed: 54321 }))).not.toEqual(resume(a));
  });

  it.each([6, 15, 40])("une ville de %i parcelles est complète, avec ou sans muraille", (n) => {
    for (let seed = 1; seed <= 12; seed++) {
      const walls = seed % 2 === 0;
      const m = new Model({ nPatches: n, seed, walls, plaza: true, citadel: seed % 3 === 0 });
      expect(m.inner).toHaveLength(n);
      expect(m.patches.every((p) => p.ward !== null)).toBe(true);
      expect(m.gates.length).toBeGreaterThan(0);
      expect(m.streets.length).toBe(m.gates.length);
      expect(m.wall !== null).toBe(walls);
      if (walls) expect(m.wall!.towers.length).toBeGreaterThan(0);
      expect(m.plaza?.ward?.kind).toBe("market");
      if (seed % 3 === 0) expect(m.citadel?.ward?.kind).toBe("castle");
      // Des bâtiments de taille raisonnable (l'unité est à peu près le mètre).
      const batiments = m.inner.flatMap((p) => p.ward!.geometry);
      expect(batiments.length).toBeGreaterThan(n * 3);
      for (const b of batiments) expect(Math.abs(square(b))).toBeLessThan(5000);
      expect(m.cityRadius).toBeGreaterThan(20);
    }
  });

  it("place les quartiers selon leurs préférences : le temple et l'administration près de la place", () => {
    let pres = 0;
    let total = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const m = new Model({ nPatches: 15, seed, plaza: true });
      for (const p of m.inner) {
        if (p.ward?.kind === "temple" || p.ward?.kind === "administration") {
          total++;
          if (m.getNeighbours(m.plaza!).includes(p)) pres++;
        }
      }
    }
    expect(total).toBeGreaterThan(0);
    expect(pres / total).toBeGreaterThan(0.6);
  });
});
