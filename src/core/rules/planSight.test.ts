import { describe, expect, it } from "vitest";
import type { PlanFurniture, SpacePlan } from "../worldgen/spacePlan";
import { cellCenter, cellOf, LIGHT_LEVEL, planCells, planLight, planSight } from "./planSight";

const glyph = { char: "#", ink: "#8a7f6e", ground: "#1c1a17" };
const meuble = (id: string, x: number, y: number, w: number, d: number, more: Partial<PlanFurniture> = {}): PlanFurniture => ({
  id, landmark: id, x, y, w, d, blocksSight: true, cover: "total", glyph, ...more,
});

/** Une pièce de 9 × 6 m (6 × 4 cases), porte au sud vers dehors. */
const vide: SpacePlan = { width: 9, depth: 6, exits: [{ to: "dehors", side: "south", at: 3, width: 1.5 }], furniture: [], unplaced: [] };

/** La même, coupée par un mur d'armoires à x = 4,5..6, sur toute la profondeur. */
const coupee: SpacePlan = { ...vide, furniture: [meuble("armoire", 4.5, 0, 1.5, 6)] };

describe("la trame d'un plan (V3.2-139)", () => {
  it("compte les cases de 1,5 m, arrondies vers le haut", () => {
    expect(planCells(vide)).toEqual({ cols: 6, rows: 4 });
    expect(planCells({ ...vide, width: 10, depth: 4 })).toEqual({ cols: 7, rows: 3 });
  });

  it("situe un point dans sa case, et rien hors du plan", () => {
    expect(cellOf(vide, { x: 0.1, y: 0.1 })).toBe(0);
    expect(cellOf(vide, { x: 2, y: 1.6 })).toBe(6 + 1);
    expect(cellOf(vide, { x: 9, y: 6 })).toBe(23); // le bord compte dans la dernière case
    expect(cellOf(vide, { x: -0.1, y: 1 })).toBeNull();
    expect(cellOf(vide, { x: 9.5, y: 1 })).toBeNull();
  });

  it("donne le centre d'une case en mètres", () => {
    expect(cellCenter(vide, 7)).toEqual({ x: 2.25, y: 2.25 });
  });
});

describe("la ligne de vue", () => {
  it("voit toute une pièce vide", () => {
    const vue = planSight(vide, { x: 0.75, y: 0.75 });
    expect(vue.size).toBe(24);
  });

  it("ne voit pas derrière un mur d'armoires, mais voit l'armoire", () => {
    const vue = planSight(coupee, { x: 0.75, y: 3 });
    expect(vue.has(cellOf(coupee, { x: 5, y: 3 })!)).toBe(true);
    expect(vue.has(cellOf(coupee, { x: 8, y: 3 })!)).toBe(false);
    expect(vue.has(cellOf(coupee, { x: 8, y: 0.5 })!)).toBe(false);
  });

  it("un meuble qui ne bloque pas la vue, ou brisé, ne cache rien", () => {
    const table = { ...vide, furniture: [meuble("table", 4.5, 0, 1.5, 6, { blocksSight: false })] };
    expect(planSight(table, { x: 0.75, y: 3 }).has(cellOf(table, { x: 8, y: 3 })!)).toBe(true);
    const brisee = { ...vide, furniture: [meuble("armoire", 4.5, 0, 1.5, 6, { broken: true })] };
    expect(planSight(brisee, { x: 0.75, y: 3 }).has(cellOf(brisee, { x: 8, y: 3 })!)).toBe(true);
  });

  it("un petit meuble qui bloque masque au moins sa propre case", () => {
    const paravent = { ...vide, furniture: [meuble("paravent", 4.6, 2.2, 0.8, 0.8)] };
    const vue = planSight(paravent, { x: 0.75, y: 2.25 });
    expect(vue.has(cellOf(paravent, { x: 8.25, y: 2.25 })!)).toBe(false);
  });

  it("borne la vue à une portée", () => {
    const vue = planSight(vide, { x: 0.75, y: 0.75 }, { range: 3 });
    expect(vue.has(cellOf(vide, { x: 2.25, y: 2.25 })!)).toBe(true);
    expect(vue.has(cellOf(vide, { x: 8.25, y: 5.25 })!)).toBe(false);
  });

  it("depuis un point hors du plan, ne voit rien", () => {
    expect(planSight(vide, { x: -3, y: 0 }).size).toBe(0);
  });
});

describe("la lumière", () => {
  it("donne l'ambiante partout sans source", () => {
    const l = planLight(vide, { ambient: "bright" });
    expect(l.cols).toBe(6);
    expect(l.rows).toBe(4);
    expect(l.light).toHaveLength(24);
    expect(l.light.every((v) => v === LIGHT_LEVEL.bright)).toBe(true);
  });

  it("une lanterne éclaire vif puis faible, et l'ombre au-delà", () => {
    const lanterne = { ...vide, furniture: [meuble("lanterne", 0, 0, 0.5, 0.5, { blocksSight: false, light: { bright: 3, dim: 3 } })] };
    const l = planLight(lanterne, { ambient: "dark" });
    expect(l.light[cellOf(lanterne, { x: 0.75, y: 0.75 })!]).toBe(LIGHT_LEVEL.bright);
    expect(l.light[cellOf(lanterne, { x: 3.75, y: 2.25 })!]).toBe(LIGHT_LEVEL.dim);
    expect(l.light[cellOf(lanterne, { x: 8.25, y: 5.25 })!]).toBe(LIGHT_LEVEL.dark);
  });

  it("une source n'éclaire pas derrière ce qui bloque la vue", () => {
    const plan = { ...coupee, furniture: [...coupee.furniture, meuble("lanterne", 2, 2.5, 0.5, 0.5, { blocksSight: false, light: { bright: 6, dim: 6 } })] };
    const l = planLight(plan, { ambient: "dark" });
    expect(l.light[cellOf(plan, { x: 2.25, y: 3.75 })!]).toBe(LIGHT_LEVEL.bright);
    expect(l.light[cellOf(plan, { x: 7, y: 3 })!]).toBe(LIGHT_LEVEL.dark);
  });

  it("une lanterne brisée s'éteint", () => {
    const plan = { ...vide, furniture: [meuble("lanterne", 0, 0, 0.5, 0.5, { blocksSight: false, broken: true, light: { bright: 3, dim: 3 } })] };
    expect(planLight(plan, { ambient: "dark" }).light.every((v) => v === LIGHT_LEVEL.dark)).toBe(true);
  });

  it("une torche portée éclaire autour de celui qui la tient", () => {
    const l = planLight(vide, { ambient: "dark", carried: [{ pos: { x: 8, y: 5 }, bright: 6, dim: 6 }] });
    expect(l.light[cellOf(vide, { x: 8, y: 5 })!]).toBe(LIGHT_LEVEL.bright);
  });

  it("le jour entre par une porte qui donne dehors", () => {
    const l = planLight(vide, { ambient: "dark", daylight: "bright" });
    expect(l.light[cellOf(vide, { x: 3.75, y: 5.25 })!]).toBe(LIGHT_LEVEL.bright);
    expect(l.light[cellOf(vide, { x: 0.75, y: 0.75 })!]).toBe(LIGHT_LEVEL.dark);
    // Par une porte intérieure, rien.
    const interieur = { ...vide, exits: [{ to: "cuisine", side: "south" as const, at: 3, width: 1.5 }] };
    expect(planLight(interieur, { ambient: "dark", daylight: "bright" }).light.every((v) => v === LIGHT_LEVEL.dark)).toBe(true);
  });

  it("une source n'assombrit jamais", () => {
    const lanterne = { ...vide, furniture: [meuble("lanterne", 0, 0, 0.5, 0.5, { blocksSight: false, light: { bright: 1, dim: 1 } })] };
    expect(planLight(lanterne, { ambient: "dim" }).light.every((v) => v >= LIGHT_LEVEL.dim)).toBe(true);
  });
});

describe("le coût", () => {
  it("un plan de 40 m de côté se calcule en moins de 5 ms", () => {
    const meubles = Array.from({ length: 12 }, (_, k) => meuble(`m${k}`, 3 * k + 1, (7 * k) % 36 + 1, 1.5, 1, { light: k % 3 === 0 ? { bright: 6, dim: 6 } : undefined }));
    const grand: SpacePlan = { width: 40, depth: 40, exits: [{ to: "dehors", side: "south", at: 19, width: 1.5 }], furniture: meubles, unplaced: [] };
    let best = Infinity;
    for (let k = 0; k < 20; k++) {
      const t = performance.now();
      planSight(grand, { x: 20, y: 20 });
      planLight(grand, { ambient: "dark", daylight: "bright", carried: [{ pos: { x: 20, y: 20 }, bright: 6, dim: 6 }] });
      best = Math.min(best, performance.now() - t);
    }
    expect(best).toBeLessThan(5);
  });
});
