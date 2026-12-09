import { describe, expect, it } from "vitest";
import type { PlanFurniture, SpacePlan } from "../worldgen/spacePlan";
import { distance } from "./geometry";
import { pousserSurLePlan, zoneApresDeplacementForce } from "./deplacementForce";

const glyph = { char: "=", ink: "#a0703c", ground: "#2b1d12" };
const meuble = (id: string, x: number, y: number, w: number, d: number): PlanFurniture => ({ id, landmark: id, x, y, w, d, blocksSight: false, cover: "half", glyph });
const salle: SpacePlan = { width: 20, depth: 10, exits: [], furniture: [], unplaced: [] };

describe("V4-68 (brique C11) — le déplacement forcé sur le plan", () => {
  it("pousse de 1,5 m en ligne droite, à l'opposé de qui pousse", () => {
    const at = { pj: { x: 4.75, y: 5.25 }, pnj: { x: 6.25, y: 5.25 } };
    const r = pousserSurLePlan({ plan: salle, at, sourceId: "pj", cibleId: "pnj", metres: 1.5, sens: "eloigner" })!;
    expect(r.metres).toBeCloseTo(1.5, 1);
    expect(r.point.y).toBeCloseTo(5.25, 1);
    expect(distance(r.point, at.pj)).toBeCloseTo(3, 1);
    expect(r.arrete).toBe(false);
  });

  it("pousse de 4,5 m (Technique de la Paume) et s'arrête sur un mur", () => {
    const at = { pj: { x: 14.25, y: 5.25 }, pnj: { x: 15.75, y: 5.25 } };
    const r = pousserSurLePlan({ plan: salle, at, sourceId: "pj", cibleId: "pnj", metres: 4.5, sens: "eloigner" })!;
    expect(r.point.x).toBeLessThan(20);
    expect(r.metres).toBeLessThan(4.5);
    expect(r.arrete).toBe(true);
  });

  it("s'arrête contre un meuble sur la ligne", () => {
    const avecTable = { ...salle, furniture: [meuble("une table", 7, 3, 1, 5)] };
    const at = { pj: { x: 4.75, y: 5.25 }, pnj: { x: 6.25, y: 5.25 } };
    const r = pousserSurLePlan({ plan: avecTable, at, sourceId: "pj", cibleId: "pnj", metres: 3, sens: "eloigner" })!;
    expect(r.point.x).toBeLessThan(7);
    expect(r.arrete).toBe(true);
  });

  it("attire vers la source, sans la dépasser", () => {
    const at = { pj: { x: 4.75, y: 5.25 }, pnj: { x: 10.25, y: 5.25 } };
    const r = pousserSurLePlan({ plan: salle, at, sourceId: "pj", cibleId: "pnj", metres: 3, sens: "attirer" })!;
    expect(distance(r.point, at.pj)).toBeLessThan(distance(at.pnj, at.pj));
    expect(r.metres).toBeCloseTo(3, 1);
  });

  it("ne passe pas sur une autre créature", () => {
    const at = { pj: { x: 4.75, y: 5.25 }, pnj: { x: 6.25, y: 5.25 }, autre: { x: 7.75, y: 5.25 } };
    const r = pousserSurLePlan({ plan: salle, at, sourceId: "pj", cibleId: "pnj", metres: 1.5, sens: "eloigner" })!;
    expect(distance(r.point, at.autre)).toBeGreaterThanOrEqual(0.5);
  });

  it("sans place connue, rien", () => {
    expect(pousserSurLePlan({ plan: salle, at: { pj: { x: 1, y: 1 } }, sourceId: "pj", cibleId: "pnj", metres: 1.5, sens: "eloigner" })).toBeNull();
  });
});

describe("V4-68 (brique C11) — sans plan, par les zones", () => {
  it("poussé de 1,5 m, il quitte le contact", () => {
    expect(zoneApresDeplacementForce("engaged", 1.5, "eloigner")).toBe("near");
    expect(zoneApresDeplacementForce("near", 1.5, "eloigner")).toBe("near");
    expect(zoneApresDeplacementForce("near", 6, "eloigner")).toBe("far");
  });
  it("attiré, il se rapproche", () => {
    expect(zoneApresDeplacementForce("near", 3, "attirer")).toBe("engaged");
    expect(zoneApresDeplacementForce("far", 1.5, "attirer")).toBe("far");
    expect(zoneApresDeplacementForce("far", 6, "attirer")).toBe("near");
    expect(zoneApresDeplacementForce("engaged", 3, "attirer")).toBe("engaged");
  });
  it("0 m : rien ne change", () => {
    expect(zoneApresDeplacementForce("engaged", 0, "eloigner")).toBe("engaged");
  });
});
