import { describe, expect, it } from "vitest";
import { bruit, casesDeLaLigne, dansLeContour, froisser, hasard } from "./trace";

/** V5-11 — le bruit et les tracés, ce qui raccorde les cellules. */
describe("bruit", () => {
  it("rend la même valeur pour le même point, entre -1 et 1, et change avec la graine", () => {
    for (let k = 0; k < 200; k++) {
      const v = bruit(12, k * 1.7, k * 0.9, 5);
      expect(v).toBe(bruit(12, k * 1.7, k * 0.9, 5));
      expect(Math.abs(v)).toBeLessThanOrEqual(1);
    }
    expect(bruit(12, 3.3, 4.4, 5)).not.toBe(bruit(13, 3.3, 4.4, 5));
  });

  it("est continu : deux points proches se ressemblent, à travers un nœud du quadrillage aussi", () => {
    for (let x = 0; x < 40; x += 0.37) expect(Math.abs(bruit(5, x, 10, 5) - bruit(5, x + 0.01, 10, 5))).toBeLessThan(0.02);
  });

  it("tire des cases réparties", () => {
    const tirages = Array.from({ length: 2000 }, (_, k) => hasard(99, k % 50, Math.floor(k / 50)));
    expect(tirages.reduce((a, b) => a + b, 0) / 2000).toBeCloseTo(0.5, 1);
  });
});

describe("froisser", () => {
  const [a, b] = [{ x: 0, y: 0 }, { x: 40, y: 10 }];

  it("garde les deux bouts, reste proche de la ligne, et ne dépend que de l'identité du tronçon", () => {
    const ligne = froisser(7, ["riviere", "3:1"], a, b, 0.12);
    expect(ligne[0]).toEqual(a);
    expect(ligne.at(-1)).toEqual(b);
    expect(ligne).toEqual(froisser(7, ["riviere", "3:1"], a, b, 0.12));
    expect(ligne).not.toEqual(froisser(7, ["riviere", "3:2"], a, b, 0.12));
    const l = Math.hypot(40, 10);
    for (const p of ligne) expect(Math.abs(p.x * b.y - p.y * b.x) / l).toBeLessThan(l * 0.3);
  });

  it("se pose sur des cases qui se touchent toutes par un côté", () => {
    const cases = casesDeLaLigne(froisser(7, ["riviere", "3:1"], a, b, 0.12));
    for (let k = 1; k < cases.length; k++) expect(Math.abs(cases[k]![0] - cases[k - 1]![0]) + Math.abs(cases[k]![1] - cases[k - 1]![1])).toBe(1);
  });
});

it("dansLeContour dit le dedans et le dehors", () => {
  const carre = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }];
  expect(dansLeContour(carre, 5, 5)).toBe(true);
  expect(dansLeContour(carre, 15, 5)).toBe(false);
});
