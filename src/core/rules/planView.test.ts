import { describe, expect, it } from "vitest";
import type { PlanFurniture, SpacePlan } from "../worldgen/spacePlan";
import { cellOf, LIGHT_LEVEL, planCells, planLight, planSight } from "./planSight";
import { planViewOf, type PlanViewInput } from "./planView";

const glyph = { char: "a", ink: "#8a7f6e", ground: "#1c1a17" };
const meuble = (id: string, x: number, y: number, w: number, d: number, more: Partial<PlanFurniture> = {}): PlanFurniture => ({
  id, landmark: id, x, y, w, d, blocksSight: true, cover: "total", glyph, ...more,
});

/** 9 × 6 m (6 × 4 cases), coupée par un mur d'armoires à x = 4,5..6 ; une porte au sud vers dehors, une à l'est vers la cave. */
const plan: SpacePlan = {
  width: 9,
  depth: 6,
  exits: [
    { to: "dehors", side: "south", at: 1.5, width: 1.5 },
    { to: "cave-secrete", side: "east", at: 3, width: 1.5 },
  ],
  furniture: [meuble("armoire", 4.5, 0, 1.5, 6), meuble("tonneau", 7.5, 1.5, 1, 1, { blocksSight: false }), meuble("table", 1.5, 1.5, 1.5, 1.5, { blocksSight: false })],
  unplaced: [],
};
const pc = { x: 0.75, y: 3 };

function entree(more: Partial<PlanViewInput> = {}): PlanViewInput {
  return {
    plan,
    from: pc,
    light: planLight(plan, { ambient: "bright" }),
    sight: planSight(plan, pc),
    darkvision: 0,
    people: [
      { id: "pj", name: "Ilse", kind: "pc", at: pc },
      { id: "aubergiste", name: "Bertrand", kind: "present", at: { x: 2.5, y: 4.5 } },
      { id: "voleur", name: "Une silhouette", kind: "sketch", at: { x: 8, y: 4.5 } },
    ],
    exposure: "indoor",
    ...more,
  };
}

describe("la vue du plan envoyée au client (V3.2-140)", () => {
  it("n'envoie que les cases vues, triées, avec leur lumière", () => {
    const vue = planViewOf(entree());
    const { cols, rows } = planCells(plan);
    expect(vue.cols).toBe(cols);
    expect(vue.rows).toBe(rows);
    expect(vue.cells.length).toBeGreaterThan(0);
    expect(vue.cells.length).toBeLessThan(cols * rows);
    expect([...vue.cells].sort((a, b) => a - b)).toEqual(vue.cells);
    expect(vue.light).toHaveLength(vue.cells.length);
    expect(vue.cells).not.toContain(cellOf(plan, { x: 8, y: 3 }));
    expect(vue.light.every((l) => l === LIGHT_LEVEL.bright)).toBe(true);
  });

  it("un présent hors de vue n'est jamais envoyé", () => {
    const vue = planViewOf(entree());
    expect(vue.people.map((p) => p.id).sort()).toEqual(["aubergiste", "pj"]);
    expect(JSON.stringify(vue)).not.toContain("silhouette");
  });

  it("ni un meuble caché derrière un autre, mais le meuble qui cache, oui", () => {
    const vue = planViewOf(entree());
    const ids = vue.furniture.map((f) => f.id).sort();
    expect(ids).toEqual(["armoire", "table"]);
  });

  it("ne dit pas où mènent les sorties : seulement leur place, et si elles donnent dehors", () => {
    const vue = planViewOf(entree());
    expect(JSON.stringify(vue)).not.toContain("cave-secrete");
    expect(vue.exits).toEqual([{ side: "south", at: 1.5, width: 1.5, outside: true }]);
  });

  it("dans le noir, sans vision dans le noir, on ne voit que sa propre case et personne d'autre", () => {
    const vue = planViewOf(entree({ light: planLight(plan, { ambient: "dark" }) }));
    expect(vue.cells).toEqual([cellOf(plan, pc)]);
    expect(vue.people.map((p) => p.id)).toEqual(["pj"]);
  });

  it("la vision dans le noir montre les cases sombres à portée, comme une lumière faible", () => {
    const vue = planViewOf(entree({ light: planLight(plan, { ambient: "dark" }), darkvision: 18 }));
    expect(vue.cells).toContain(cellOf(plan, { x: 2.5, y: 4.5 }));
    expect(vue.light.every((l) => l === LIGHT_LEVEL.dim)).toBe(true);
    expect(vue.people.map((p) => p.id)).toContain("aubergiste");
  });

  it("garde le caractère de repli de chaque meuble envoyé", () => {
    const vue = planViewOf(entree());
    expect(vue.furniture.every((f) => f.glyph.char.length > 0)).toBe(true);
  });

  it("un personnage hors du plan ne voit rien, mais reste dessiné", () => {
    const vue = planViewOf(entree({ from: null, sight: new Set() }));
    expect(vue.cells).toEqual([]);
    expect(vue.furniture).toEqual([]);
    expect(vue.people.map((p) => p.id)).toEqual(["pj"]);
  });
});

describe("les objets au sol sur le plan (V4-180)", () => {
  it("n'envoie que ceux des cases vues, avec leur nom", () => {
    const vue = planViewOf(entree({ ground: [
      { id: "epee", label: "Épée longue", at: { x: 1, y: 3 } },
      { id: "dague", label: "Dague cachée", at: { x: 8, y: 3 } },
    ] }));
    expect(vue.ground).toEqual([{ id: "epee", label: "Épée longue", x: 1, y: 3 }]);
    expect(JSON.stringify(vue)).not.toContain("Dague cachée");
  });

  it("sans objet au sol, la liste est vide", () => {
    expect(planViewOf(entree()).ground).toEqual([]);
  });
});
