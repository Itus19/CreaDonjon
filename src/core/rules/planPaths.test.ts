import { describe, expect, it } from "vitest";
import type { PlanFurniture, SpacePlan } from "../worldgen/spacePlan";
import { walkDistances } from "./planPaths";

const glyph = { char: "=", ink: "#a0703c", ground: "#2b1d12" };
const meuble = (id: string, x: number, y: number, w: number, d: number): PlanFurniture => ({
  id, landmark: id, x, y, w, d, blocksSight: false, cover: "half", glyph,
});
const vide: SpacePlan = { width: 10, depth: 6, exits: [], furniture: [], unplaced: [] };

describe("la distance à pied sur le plan (V3.2-127)", () => {
  it("sans meuble, c'est presque la ligne droite", () => {
    const d = walkDistances(vide, { x: 1.25, y: 3.25 });
    expect(d({ x: 8.25, y: 3.25 })).toBeCloseTo(7, 5);
    expect(d({ x: 4.25, y: 0.25 })).toBeGreaterThanOrEqual(Math.hypot(3, 3) - 1e-9);
    expect(d({ x: 4.25, y: 0.25 })).toBeLessThan(5);
  });

  it("un comptoir en travers oblige à le contourner", () => {
    // Un comptoir de 0 à 8 m, à mi-hauteur : seul le bout droit laisse passer.
    const plan = { ...vide, furniture: [meuble("le comptoir", 0, 2.5, 8, 1)] };
    const d = walkDistances(plan, { x: 1.25, y: 1.25 });
    const enFace = { x: 1.25, y: 4.75 };
    expect(d(enFace)).toBeGreaterThan(12);
  });

  it("un endroit enclos est hors d'atteinte", () => {
    const plan = { ...vide, furniture: [meuble("mur-n", 6, 0, 4, 0.5), meuble("mur-o", 6, 0, 0.5, 6)] };
    const d = walkDistances(plan, { x: 1.25, y: 1.25 });
    expect(d({ x: 8.25, y: 3.25 })).toBe(Number.POSITIVE_INFINITY);
  });

  it("depuis un meuble (monté sur la table), on en descend", () => {
    const plan = { ...vide, furniture: [meuble("une table", 2, 2, 2, 2)] };
    const d = walkDistances(plan, { x: 3, y: 3 });
    expect(d({ x: 6.25, y: 3.25 })).toBeLessThan(4);
  });
});
