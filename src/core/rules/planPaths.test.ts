import { describe, expect, it } from "vitest";
import type { PlanFurniture, SpacePlan } from "../worldgen/spacePlan";
import { longueurDuTrace, walkDistances, walkPath } from "./planPaths";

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

  it("V4-258 : qui traverse les meubles passe tout droit, à double coût dans la matière", () => {
    const plan = { ...vide, furniture: [meuble("le comptoir", 0, 2.5, 8, 1)] };
    const d = walkDistances(plan, { x: 1.25, y: 1.25 }, { traverseLesMeubles: true });
    expect(d({ x: 1.25, y: 4.75 })).toBeCloseTo(4.5, 5);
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

describe("V4-65 — le tracé du chemin à pied", () => {
  it("sans meuble : du départ à l'arrivée, presque en ligne droite", () => {
    const t = walkPath(vide, { x: 1.25, y: 3.25 }, { x: 8.25, y: 3.25 });
    expect(t[0]).toEqual({ x: 1.25, y: 3.25 });
    expect(t.at(-1)).toEqual({ x: 8.25, y: 3.25 });
    expect(t.every((p) => Math.abs(p.y - 3.25) < 1e-9)).toBe(true);
  });

  it("un comptoir en travers : le tracé passe par son bout libre", () => {
    const plan = { ...vide, furniture: [meuble("le comptoir", 0, 2.5, 8, 1)] };
    const t = walkPath(plan, { x: 1.25, y: 1.25 }, { x: 1.25, y: 4.75 });
    expect(t.some((p) => p.x > 8)).toBe(true);
    // Jamais sur le comptoir.
    expect(t.some((p) => p.x < 8 && p.y > 2.5 && p.y < 3.5)).toBe(false);
  });

  it("hors d'atteinte : la ligne droite, faute de mieux", () => {
    const plan = { ...vide, furniture: [meuble("mur-n", 6, 0, 4, 0.5), meuble("mur-o", 6, 0, 0.5, 6)] };
    expect(walkPath(plan, { x: 1.25, y: 1.25 }, { x: 8.25, y: 3.25 })).toEqual([{ x: 1.25, y: 1.25 }, { x: 8.25, y: 3.25 }]);
  });
});

describe("V4-91 — le coût du chemin : terrain difficile, allure, espace des autres", () => {
  const depart = { x: 0.25, y: 3.25 };
  const arrivee = { x: 9.75, y: 3.25 };
  // Une bande de boue de 1 m de large en travers de toute la pièce, sauf une trouée au nord.
  const boue = (p: { x: number; y: number }) => (p.x > 4 && p.x < 5 ? 2 : 1);

  it("tout droit dans la boue : chaque mètre de boue en coûte deux", () => {
    const d = walkDistances(vide, depart, { facteur: boue });
    expect(d(arrivee)).toBeCloseTo(9.5 + 1, 5);
  });

  it("le chemin passe par la boue quand le détour coûte plus cher, et la contourne quand il coûte moins", () => {
    // La boue ne couvre que le bas de la pièce (y > 1) : le détour par le haut fait 2 × 2,5 m de diagonale en plus.
    const boueBasse = (p: { x: number; y: number }) => (p.x > 3 && p.x < 7 && p.y > 1 ? 2 : 1);
    const cout = walkDistances(vide, depart, { facteur: boueBasse })(arrivee);
    const tout = walkPath(vide, depart, arrivee, { facteur: boueBasse });
    // Traverser 4 m de boue coûte 4 de plus ; le détour par le haut coûte moins : le chemin le prend.
    expect(tout.some((p) => p.y < 1)).toBe(true);
    expect(cout).toBeLessThan(9.5 + 4);
    // Une boue épaisse sur toute la hauteur : plus de détour possible, il faut la traverser.
    const partout = walkPath(vide, depart, arrivee, { facteur: (p) => (p.x > 3 && p.x < 7 ? 2 : 1) });
    expect(partout.every((p) => Math.abs(p.y - 3.25) < 1e-9)).toBe(true);
  });

  it("l'allure s'ajoute au terrain : ramper dans la boue coûte trois mètres par mètre", () => {
    const d = walkDistances(vide, depart, { facteur: boue, surcout: 1 });
    expect(d(arrivee)).toBeCloseTo(8.5 * 2 + 1 * 3, 5);
  });

  it("un tas (meuble « difficult ») se traverse à double coût ; un meuble brisé aussi", () => {
    const tas: PlanFurniture = { ...meuble("un tas de filets", 4, 0, 1, 6), difficult: true };
    expect(walkDistances({ ...vide, furniture: [tas] }, depart)(arrivee)).toBeCloseTo(10.5, 5);
    const brise: PlanFurniture = { ...meuble("une table", 4, 0, 1, 6), broken: true };
    expect(walkDistances({ ...vide, furniture: [brise] }, depart)(arrivee)).toBeCloseTo(10.5, 5);
    expect(walkDistances({ ...vide, furniture: [meuble("une table", 4, 0, 1, 6)] }, depart)(arrivee)).toBe(Number.POSITIVE_INFINITY);
  });

  it("un espace barré (un ennemi qu'on ne traverse pas) se contourne", () => {
    const ennemi = { x: 5.25, y: 3.25 };
    const t = walkPath(vide, depart, arrivee, { bloque: (p) => Math.hypot(p.x - ennemi.x, p.y - ennemi.y) < 0.5 });
    expect(t.some((p) => Math.hypot(p.x - ennemi.x, p.y - ennemi.y) < 0.5)).toBe(false);
    expect(longueurDuTrace(t)).toBeGreaterThan(9.5);
  });
});
