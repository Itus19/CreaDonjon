import { describe, expect, it } from "vitest";
import { abriParLesObstacles, caseDe, surTerrainDifficile, zObstacles, type Obstacle } from "./obstaclesDuCombat";
import { coutDuPas } from "./zones";

/**
 * V4-161 — les obstacles que le MJ peint sur le plan du combat (cases de
 * 1,50 m) : mur (abri total), abri important, abri partiel, terrain difficile.
 * Le centre d'une case (c, r) est ((c + 0,5) × 1,5 ; (r + 0,5) × 1,5).
 */
const centre = (c: number, r: number) => ({ x: (c + 0.5) * 1.5, y: (r + 0.5) * 1.5 });
const o = (c: number, r: number, k: Obstacle["k"]): Obstacle => ({ c, r, k });

describe("les obstacles du plan", () => {
  it("le schéma : des cases entières, quatre sortes, une seule fois chacune", () => {
    expect(zObstacles.safeParse([o(0, 0, "wall"), o(1, 0, "half")]).success).toBe(true);
    expect(zObstacles.safeParse([o(0, 0, "wall"), o(0, 0, "half")]).success).toBe(false);
    expect(zObstacles.safeParse([{ c: 0.5, r: 0, k: "wall" }]).success).toBe(false);
    expect(zObstacles.safeParse([{ c: 0, r: 0, k: "lava" }]).success).toBe(false);
  });

  it("la case d'un point", () => {
    expect(caseDe({ x: 0.2, y: 1.6 })).toEqual({ c: 0, r: 1 });
    expect(caseDe({ x: -0.1, y: 0 })).toEqual({ c: -1, r: 0 });
  });

  it("un mur entre l'attaquant et la cible : abri total ; une caisse : partiel ; un muret haut : important", () => {
    const de = centre(0, 0);
    const vers = centre(4, 0);
    expect(abriParLesObstacles([o(2, 0, "wall")], de, vers)).toBe("total");
    expect(abriParLesObstacles([o(2, 0, "half")], de, vers)).toBe("half");
    expect(abriParLesObstacles([o(2, 0, "three_quarters")], de, vers)).toBe("three_quarters");
    expect(abriParLesObstacles([], de, vers)).toBe("none");
  });

  it("le plus fort l'emporte ; le terrain difficile n'abrite pas ; un obstacle hors de la ligne ne compte pas", () => {
    const de = centre(0, 0);
    const vers = centre(4, 0);
    expect(abriParLesObstacles([o(1, 0, "half"), o(3, 0, "three_quarters")], de, vers)).toBe("three_quarters");
    expect(abriParLesObstacles([o(2, 0, "difficult")], de, vers)).toBe("none");
    expect(abriParLesObstacles([o(2, 1, "wall")], de, vers)).toBe("none");
  });

  it("une ligne qui longe le bord d'une case sans y entrer ne compte pas", () => {
    // De (0,0) à (4,0) en coins de cases : la ligne y = 1,5 longe le bas de la case (1, 0) et le haut de (1, 1).
    expect(abriParLesObstacles([o(1, 0, "wall")], { x: 0, y: 1.5 }, { x: 6, y: 1.5 })).toBe("none");
  });

  it("l'obstacle sur lequel on se tient n'abrite pas", () => {
    expect(abriParLesObstacles([o(0, 0, "half")], centre(0, 0), centre(4, 0))).toBe("none");
    expect(abriParLesObstacles([o(4, 0, "half")], centre(0, 0), centre(4, 0))).toBe("none");
  });

  it("une autre créature sur la ligne donne l'abri partiel, un obstacle plus fort passe devant", () => {
    expect(abriParLesObstacles([], centre(0, 0), centre(4, 0), [centre(2, 0)])).toBe("half");
    expect(abriParLesObstacles([o(3, 0, "wall")], centre(0, 0), centre(4, 0), [centre(2, 0)])).toBe("total");
  });

  it("le terrain difficile peint compte double au pas, avec celui des zones", () => {
    const obstacles = [o(1, 0, "difficult")];
    expect(surTerrainDifficile(obstacles, centre(1, 0))).toBe(true);
    expect(surTerrainDifficile(obstacles, centre(2, 0))).toBe(false);
    // Trois cases vers l'est (4,5 m), dont une difficile : 1,5 m de plus.
    expect(coutDuPas([], centre(0, 0), centre(3, 0), (p) => surTerrainDifficile(obstacles, p))).toBeCloseTo(6, 1);
    expect(coutDuPas([], centre(0, 0), centre(3, 0))).toBeCloseTo(4.5, 5);
  });
});
