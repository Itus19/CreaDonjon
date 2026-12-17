import { describe, expect, it } from "vitest";
import { basculerCase, casesTraversees, obstaclesAvecLePiege, piegesAuPassage } from "./piegesDuPlan";
import { zObstacles } from "./obstaclesDuCombat";
import { zTrapInstance } from "../schemas/blocks/traps";

// Une case fait 1,50 m : la case (2, 0) va de x = 3 à 4,5.
const centre = (c: number, r: number) => ({ x: c * 1.5 + 0.75, y: r * 1.5 + 0.75 });

describe("V4-96 — un piège sur le plan de bataille (esquisse C)", () => {
  it("un clic pose une case, un second l'enlève", () => {
    const une = basculerCase([], 2, 0);
    expect(une).toEqual([{ c: 2, r: 0 }]);
    expect(basculerCase(une, 2, 0)).toEqual([]);
  });

  it("le bloc garde les cases d'un piège, sans doublon", () => {
    const base = { id: "fosse-1", cle: "hidden-pit", palier: 1, piece: null, objet: null, etat: "arme", declenchements: 0 };
    const combatId = "3f2b6c1e-8d4a-4c3b-9a1e-2b7c5d6e8f90";
    expect(zTrapInstance.safeParse({ ...base, plan: { combatId, cases: [{ c: 1, r: 1 }] } }).success).toBe(true);
    expect(zTrapInstance.safeParse({ ...base, plan: { combatId, cases: [{ c: 1, r: 1 }, { c: 1, r: 1 }] } }).success).toBe(false);
    expect(zTrapInstance.safeParse(base).success).toBe(true);
  });

  it("un jeton qui traverse la case du piège y entre, même sans s'y arrêter", () => {
    expect(casesTraversees(centre(0, 0), centre(4, 0))).toEqual([
      { c: 1, r: 0 },
      { c: 2, r: 0 },
      { c: 3, r: 0 },
      { c: 4, r: 0 },
    ]);
    const pieges = [{ id: "fosse-1", cases: [{ c: 2, r: 0 }] }];
    expect(piegesAuPassage(pieges, centre(0, 0), centre(4, 0))).toEqual(["fosse-1"]);
    expect(piegesAuPassage(pieges, centre(0, 0), centre(1, 0))).toEqual([]);
  });

  it("un jeton déjà sur le piège qui en sort ne le redéclenche pas ; un jeton posé dessus, si", () => {
    const pieges = [{ id: "fosse-1", cases: [{ c: 2, r: 0 }, { c: 3, r: 0 }] }];
    expect(piegesAuPassage(pieges, centre(2, 0), centre(3, 0))).toEqual([]);
    expect(piegesAuPassage(pieges, null, centre(3, 0))).toEqual(["fosse-1"]);
  });

  it("repéré, le piège se voit sur le plan de toute la table, sans écraser un mur ; retiré, il s'efface", () => {
    const avant = [{ c: 2, r: 0, k: "wall" as const }];
    const apres = obstaclesAvecLePiege(avant, [{ c: 2, r: 0 }, { c: 3, r: 0 }]);
    expect(apres).toEqual([{ c: 2, r: 0, k: "wall" }, { c: 3, r: 0, k: "trap" }]);
    expect(zObstacles.safeParse(apres).success).toBe(true);
    expect(obstaclesAvecLePiege(apres, [{ c: 2, r: 0 }, { c: 3, r: 0 }], true)).toEqual(avant);
  });
});
