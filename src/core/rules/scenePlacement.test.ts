import { describe, expect, it } from "vitest";
import type { SpacePlan } from "../worldgen/spacePlan";
import { emptyScene, type SceneState } from "./scene";
import { refreshPositions } from "./scenePlacement";

const salle: SpacePlan = {
  width: 10,
  depth: 8,
  exits: [{ to: "dehors", side: "south", at: 4, width: 1.5 }],
  furniture: [{ id: "le-comptoir-1", landmark: "le comptoir", x: 3, y: 0, w: 4, d: 1, blocksSight: false, cover: "half", glyph: { char: "=", ink: "#a0703c", ground: "#2b1d12" } }],
  unplaced: [],
};

function scene(): SceneState {
  const s = emptyScene("auberge");
  return { ...s, present: [{ entityId: "tavernier", zone: "far", room: null }, { entityId: "cuisinier", zone: "near", room: "Cuisine" }] };
}

describe("les positions de la scène (V3.2-125)", () => {
  const params = { pcId: "pj", entry: "dehors", nearOf: (id: string) => (id === "tavernier" ? "le comptoir" : null), seed: 5 };

  it("pose le personnage et les présents de sa pièce, pas ceux d'une autre pièce", () => {
    const next = refreshPositions(scene(), salle, params);
    expect(next.positions?.locationId).toBe("auberge");
    expect(next.positions?.room).toBeNull();
    expect(Object.keys(next.positions!.at).sort()).toEqual(["pj", "tavernier"]);
  });

  it("réécrit la zone des présents d'après la distance au personnage", () => {
    const next = refreshPositions(scene(), salle, params);
    expect(next.present.find((p) => p.entityId === "tavernier")?.zone).toBe("near");
    // Ailleurs : intouché.
    expect(next.present.find((p) => p.entityId === "cuisinier")?.zone).toBe("near");
  });

  it("garde les positions d'un tour à l'autre dans la même pièce, et oublie qui est parti", () => {
    const once = refreshPositions(scene(), salle, params);
    const moved = { ...once, positions: { ...once.positions!, at: { ...once.positions!.at, pj: { x: 1.25, y: 1.25 } } } };
    const sansTavernier = { ...moved, present: moved.present.filter((p) => p.entityId !== "tavernier") };
    const twice = refreshPositions(sansTavernier, salle, params);
    expect(twice.positions!.at.pj).toEqual({ x: 1.25, y: 1.25 });
    expect(twice.positions!.at.tavernier).toBeUndefined();
  });

  it("une zone changée par le récit fait foi : la personne est reposée dans cette zone", () => {
    const once = refreshPositions(scene(), salle, params);
    const approche = { ...once, present: once.present.map((p) => (p.entityId === "tavernier" ? { ...p, zone: "engaged" as const } : p)) };
    const next = refreshPositions(approche, salle, params);
    expect(next.present.find((p) => p.entityId === "tavernier")?.zone).toBe("engaged");
    const pj = next.positions!.at.pj!;
    const t = next.positions!.at.tavernier!;
    expect(Math.hypot(pj.x - t.x, pj.y - t.y)).toBeLessThanOrEqual(1.5);
  });

  it("repart de zéro dans une autre pièce", () => {
    const once = refreshPositions(scene(), salle, params);
    const ailleurs: SceneState = { ...once, room: { locationId: "auberge", name: "Cuisine", description: "", anchored: true } };
    const next = refreshPositions(ailleurs, salle, { ...params, entry: "@lieu" });
    expect(next.positions?.room).toBe("Cuisine");
    expect(Object.keys(next.positions!.at).sort()).toEqual(["cuisinier", "pj"]);
  });

  it("ne touche à rien pendant un combat", () => {
    const enCombat = { ...scene(), activeCombatId: "combat-1" };
    expect(refreshPositions(enCombat, salle, params)).toBe(enCombat);
  });
});
