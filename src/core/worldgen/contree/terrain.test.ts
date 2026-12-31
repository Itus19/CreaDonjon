import { describe, expect, it } from "vitest";
import { BIOMES } from "../biomes";
import { cadreDe, rangDe } from "./cadre";
import { mondeDEssai } from "./essai";
import { batirLeTerrain } from "./terrain";

/** V5-11, rang 1. */
describe("batirLeTerrain", () => {
  const { monde } = mondeDEssai({ hauteur: 60 });

  it("rend la même case au bit près, quel que soit le cadre qui la demande", () => {
    const grand = batirLeTerrain(monde, { i0: 60, j0: 40, l: 60, h: 50 });
    const petit = batirLeTerrain(monde, { i0: 78, j0: 55, l: 8, h: 8 });
    for (let j = 55; j < 63; j++) for (let i = 78; i < 86; i++) {
      const [a, b] = [rangDe(grand.cadre, i, j), rangDe(petit.cadre, i, j)];
      for (const colonne of ["altitude", "pente", "temperature", "pluie", "biome", "cellule"] as const) expect(grand[colonne][a]).toBe(petit[colonne][b]);
    }
  });

  it("met chaque case dans sa cellule, et rien hors de la carte", () => {
    const t = batirLeTerrain(monde, cadreDe({ x0: -3, y0: 40, x1: 45, y1: 80 }));
    expect(t.cellule[rangDe(t.cadre, -1, 60)]).toBe(-1);
    expect(t.cellule[rangDe(t.cadre, 20, 60)]).toBe(4);
    expect(t.cellule[rangDe(t.cadre, 41, 60)]).toBe(5);
  });

  it("n'a pas de falaise au bord d'une cellule", () => {
    const t = batirLeTerrain(monde, { i0: 60, j0: 50, l: 40, h: 20 });
    const saut = (i: number) => Math.max(...Array.from({ length: 20 }, (_, v) => Math.abs(t.altitude[rangDe(t.cadre, i, 50 + v)]! - t.altitude[rangDe(t.cadre, i + 1, 50 + v)]!)));
    const ailleurs = Math.max(...Array.from({ length: 15 }, (_, k) => saut(62 + k)));
    expect(saut(79)).toBeLessThanOrEqual(ailleurs * 1.5);
  });

  it("refroidit en montant et garde le biome de la terre, même au bord de la mer", () => {
    const t = batirLeTerrain(monde, { i0: 30, j0: 0, l: 30, h: 40 });
    expect(new Set([...t.biome].map((b) => BIOMES[b]))).toEqual(new Set(["grassland"]));
    const rangs = [...t.altitude.keys()].filter((k) => t.cellule[k] === 1).sort((a, b) => t.altitude[a]! - t.altitude[b]!);
    const moyenne = (ks: number[]) => ks.reduce((n, k) => n + t.temperature[k]!, 0) / ks.length;
    expect(moyenne(rangs.slice(-100))).toBeLessThan(moyenne(rangs.slice(0, 100)));
  });
});
