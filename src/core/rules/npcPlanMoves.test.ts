import { describe, expect, it } from "vitest";
import type { PlanFurniture, SpacePlan } from "../worldgen/spacePlan";
import { distance } from "./geometry";
import { coverBetween } from "./planCover";
import { moveToward, seekCover, speedInMetres, stepAway, stepToward, vitesseDeNage } from "./npcPlanMoves";
import { terrainPourLePas } from "./deplacement";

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

describe("les détours autour des meubles (V3.2-127)", () => {
  // Un comptoir de 0 à 16 m en travers de la cour : il faut passer par le bout est.
  const bar: SpacePlan = { ...cour, furniture: [meuble("le comptoir", 0, 4.5, 16, 1)] };

  it("à 4 m à vol d'oiseau mais derrière le comptoir, le garde n'arrive pas au contact en un tour", () => {
    const at = { garde: { x: 3, y: 2.75 }, pj: { x: 3, y: 6.75 } };
    const m = moveToward(bar, at, "garde", "pj", 9)!;
    expect(m.contact).toBe(false);
    expect(m.metres).toBeLessThanOrEqual(9);
    // Il est parti vers le bout du comptoir, pas resté collé derrière.
    expect(m.point.x).toBeGreaterThan(at.garde.x);
  });

  it("le PJ va vers un repère par le chemin qui contourne", () => {
    const at = { pj: { x: 3, y: 2.75 } };
    const m = stepToward(bar, at, "pj", { x: 3, y: 6.75 }, 30)!;
    expect(m.reached).toBe(true);
    expect(m.metres).toBeGreaterThan(20);
  });
});

describe("V4-184 — nager et s'éloigner", () => {
  it("lit la vitesse de nage, en pieds ou en mètres", () => {
    expect(vitesseDeNage("10 ft., Swim 60 ft.")).toBe(18);
    expect(vitesseDeNage("3 m, nage 18 m")).toBe(18);
    expect(vitesseDeNage("30 ft.")).toBeNull();
  });

  it("s'éloigne de la menace autant que son pas le permet", () => {
    const at = { pieuvre: { x: 4, y: 5 }, pj: { x: 3, y: 5 } };
    const m = stepAway(cour, at, "pieuvre", "pj", 6)!;
    expect(m.metres).toBeLessThanOrEqual(6);
    expect(distance(m.point, at.pj)).toBeGreaterThan(distance(at.pieuvre, at.pj) + 3);
  });

  it("sans menace posée : rien", () => {
    expect(stepAway(cour, { pieuvre: { x: 4, y: 5 } }, "pieuvre", "pj", 6)).toBeNull();
  });
});

describe("V4-182 — le pas d'un PNJ lit le terrain précis", () => {
  const nue: SpacePlan = { width: 30, depth: 10, exits: [], furniture: [], unplaced: [] };
  it("dans une zone de terrain difficile, il parcourt la moitié de sa vitesse", () => {
    const terrain = terrainPourLePas({ allure: { mode: "marche", aTerre: false, traine: false, vitesses: {} }, soi: "medium", autres: [], lieuDifficile: false, facteurDesZones: () => 2 });
    const m = moveToward(nue, { garde: { x: 1, y: 5 }, pj: { x: 28, y: 5 } }, "garde", "pj", 9, terrain)!;
    expect(m.contact).toBe(false);
    expect(distance({ x: 1, y: 5 }, m.point)).toBeLessThanOrEqual(4.5 + 1e-6);
    expect(distance({ x: 1, y: 5 }, m.point)).toBeGreaterThan(3.5);
  });
  it("l'espace d'un ennemi de sa taille lui barre le passage, pas celui d'un ennemi plus grand de deux crans", () => {
    const terrain = terrainPourLePas({ allure: { mode: "marche", aTerre: false, traine: false, vitesses: {} }, soi: "medium", autres: [{ point: { x: 5, y: 5 }, taille: "medium", allie: false, neutralise: false }, { point: { x: 15, y: 5 }, taille: "huge", allie: false, neutralise: false }], lieuDifficile: false });
    expect(terrain.bloque?.({ x: 5, y: 5 })).toBe(true);
    expect(terrain.bloque?.({ x: 15, y: 5 })).toBe(false);
    expect(terrain.facteur?.({ x: 15, y: 5 })).toBe(2);
  });
});
