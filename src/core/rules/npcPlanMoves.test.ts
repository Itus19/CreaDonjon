import { describe, expect, it } from "vitest";
import type { PlanFurniture, SpacePlan } from "../worldgen/spacePlan";
import { distance } from "./geometry";
import { coverBetween } from "./planCover";
import { moveToward, seekCover, speedInMetres, stepToward } from "./npcPlanMoves";

const glyph = { char: "=", ink: "#a0703c", ground: "#2b1d12" };
const meuble = (id: string, x: number, y: number, w: number, d: number, more: Partial<PlanFurniture> = {}): PlanFurniture => ({
  id, landmark: id, x, y, w, d, blocksSight: false, cover: "half", glyph, ...more,
});
/** Une cour de 20 × 10 m, un muret au milieu. */
const cour: SpacePlan = { width: 20, depth: 10, exits: [{ to: "dehors", side: "south", at: 9, width: 1.5 }], furniture: [meuble("un muret", 9, 4, 1, 2)], unplaced: [] };

describe("les déplacements d'un PNJ sur le plan (V3.2-127)", () => {
  it("lit sa vitesse dans la fiche allégée, 9 m sinon", () => {
    expect(speedInMetres("9 m")).toBe(9);
    expect(speedInMetres("12 m, nage 6 m")).toBe(12);
    expect(speedInMetres("30 ft.")).toBe(9);
    expect(speedInMetres("")).toBe(9);
  });

  it("à portée de sa vitesse, il va au contact", () => {
    const at = { garde: { x: 2, y: 2 }, pj: { x: 8, y: 2 } };
    const m = moveToward(cour, at, "garde", "pj", 9)!;
    expect(distance(m.point, at.pj)).toBeLessThanOrEqual(1.5);
    expect(m.contact).toBe(true);
  });

  it("trop loin, il fait le chemin qu'il peut, sans dépasser sa vitesse", () => {
    const at = { garde: { x: 1, y: 8 }, pj: { x: 19, y: 8 } };
    const m = moveToward(cour, at, "garde", "pj", 9)!;
    expect(m.metres).toBeLessThanOrEqual(9);
    expect(m.contact).toBe(false);
    expect(distance(m.point, at.pj)).toBeLessThan(distance(at.garde, at.pj));
  });

  it("un tireur à découvert cherche un abri à portée", () => {
    const at = { archer: { x: 11, y: 8 }, pj: { x: 2, y: 5 } };
    expect(coverBetween(cour, at.pj, at.archer)).toBe("none");
    const m = seekCover(cour, at, "archer", "pj", 9)!;
    expect(m.level).toBe("half");
    expect(coverBetween(cour, at.pj, m.point)).toBe("half");
    expect(m.metres).toBeLessThanOrEqual(9);
  });

  it("déjà à l'abri, ou sans abri à portée, il ne bouge pas", () => {
    expect(seekCover(cour, { archer: { x: 11, y: 5 }, pj: { x: 2, y: 5 } }, "archer", "pj", 9)).toBeNull();
    const nue = { ...cour, furniture: [] };
    expect(seekCover(nue, { archer: { x: 11, y: 5 }, pj: { x: 2, y: 5 } }, "archer", "pj", 9)).toBeNull();
  });
});

describe("aller vers un point, sans dépasser sa vitesse (V3.2-127, le PJ en combat)", () => {
  it("à portée, il y arrive", () => {
    const at = { pj: { x: 2, y: 2 } };
    const m = stepToward(cour, at, "pj", { x: 6, y: 2 }, 9)!;
    expect(m.reached).toBe(true);
    expect(distance(m.point, { x: 6, y: 2 })).toBeLessThan(0.5);
    expect(m.metres).toBeLessThanOrEqual(9);
  });

  it("trop loin, il fait le chemin qu'il peut", () => {
    const at = { pj: { x: 1, y: 8 } };
    const m = stepToward(cour, at, "pj", { x: 19, y: 8 }, 9)!;
    expect(m.reached).toBe(false);
    expect(m.metres).toBeLessThanOrEqual(9);
    expect(distance(m.point, { x: 19, y: 8 })).toBeLessThan(18);
  });

  it("pas posé : rien", () => {
    expect(stepToward(cour, {}, "pj", { x: 5, y: 5 }, 9)).toBeNull();
  });
});
