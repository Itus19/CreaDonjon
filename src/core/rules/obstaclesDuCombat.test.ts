import { describe, expect, it } from "vitest";
import { abriParLesObstacles, auDessusDuVide, caseDe, surDeLEau, metresSurLesCases, obstaclesSousLeSaut, sortieDeLObjet, traceDElan, surTerrainDifficile, traverseLeVide, zObstacles, type Obstacle } from "./obstaclesDuCombat";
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

describe("V4-182 — l'eau, la paroi et le vide peints", () => {
  const cases = [
    { c: 1, r: 0, k: "water" as const },
    { c: 2, r: 0, k: "water" as const },
    { c: 4, r: 0, k: "void" as const },
  ];
  it("compte les mètres passés dans l'eau, sans abri", () => {
    expect(metresSurLesCases(cases, { x: 0.75, y: 0.75 }, { x: 5.25, y: 0.75 }, "water")).toBeCloseTo(3, 1);
    expect(abriParLesObstacles(cases, { x: 0.75, y: 0.75 }, { x: 5.25, y: 0.75 })).toBe("none");
  });
  it("le vide : traversé ou non", () => {
    expect(traverseLeVide(cases, { x: 0.75, y: 0.75 }, { x: 8.25, y: 0.75 })).toBe(true);
    expect(traverseLeVide(cases, { x: 0.75, y: 0.75 }, { x: 5.25, y: 0.75 })).toBe(false);
    expect(auDessusDuVide(cases, { x: 6.75, y: 0.75 })).toBe(true);
  });
  it("les nouvelles sortes passent la validation", () => {
    expect(zObstacles.safeParse([{ c: 0, r: 0, k: "sheer" }]).success).toBe(true);
  });
});

describe("V4-182 (esquisse A) — obstacles bas et hauts sous un saut", () => {
  const bas = [{ c: 2, r: 0, k: "low" as const }];
  const haut = [{ c: 2, r: 0, k: "high" as const }];
  it("un saut par-dessus un obstacle bas demande Athlétisme, et dit où revenir (devant l'obstacle)", () => {
    const r = obstaclesSousLeSaut(bas, { x: 0.75, y: 0.75 }, { x: 5.25, y: 0.75 });
    expect(r.haut).toBe(false);
    expect(r.retour).not.toBeNull();
    expect(r.retour!.x).toBeLessThan(3);
    expect(r.retour!.x).toBeGreaterThanOrEqual(0.75);
  });
  it("un obstacle haut sur la trajectoire refuse le saut ; rien sur la trajectoire, rien à faire", () => {
    expect(obstaclesSousLeSaut(haut, { x: 0.75, y: 0.75 }, { x: 5.25, y: 0.75 }).haut).toBe(true);
    expect(obstaclesSousLeSaut(bas, { x: 0.75, y: 3.75 }, { x: 5.25, y: 3.75 })).toEqual({ haut: false, retour: null });
  });
  it("à pied, l'obstacle bas est un terrain difficile ; le haut se grimpe ; aucun ne donne d'abri", () => {
    expect(surTerrainDifficile(bas, { x: 3.5, y: 0.5 })).toBe(true);
    expect(abriParLesObstacles([...bas, ...haut], { x: 0.75, y: 0.75 }, { x: 5.25, y: 0.75 })).toBe("none");
    expect(zObstacles.safeParse([{ c: 0, r: 0, k: "low" }, { c: 1, r: 0, k: "high" }]).success).toBe(true);
  });
});

describe("V4-182 (esquisse A) — l'élan à la table : 3 m libres derrière le jeton", () => {
  it("la trace part à l'opposé du saut ; libre sur un plan vide", () => {
    const r = traceDElan({ obstacles: [], autres: [], depart: { x: 6, y: 0.75 }, vers: { x: 9, y: 0.75 } });
    expect(r.a.x).toBeCloseTo(3);
    expect(r.a.y).toBeCloseTo(0.75);
    expect(r.libre).toBe(true);
  });
  it("un mur, un obstacle, le vide ou une créature derrière : pas de place", () => {
    expect(traceDElan({ obstacles: [{ c: 2, r: 0, k: "wall" }], autres: [], depart: { x: 6, y: 0.75 }, vers: { x: 9, y: 0.75 } }).libre).toBe(false);
    expect(traceDElan({ obstacles: [{ c: 2, r: 0, k: "difficult" }], autres: [], depart: { x: 6, y: 0.75 }, vers: { x: 9, y: 0.75 } }).libre).toBe(true);
    expect(traceDElan({ obstacles: [], autres: [{ x: 4.5, y: 0.75 }], depart: { x: 6, y: 0.75 }, vers: { x: 9, y: 0.75 } }).libre).toBe(false);
  });
});

describe("V4-224 — sur une case d'eau peinte", () => {
  it("la case qui porte le point", () => {
    const eau: Obstacle[] = [{ c: 2, r: 1, k: "water" }];
    expect(surDeLEau(eau, { x: 3.2, y: 2 })).toBe(true);
    expect(surDeLEau(eau, { x: 1, y: 2 })).toBe(false);
    expect(surDeLEau([{ c: 2, r: 1, k: "difficult" }], { x: 3.2, y: 2 })).toBe(false);
  });
});

describe("sortir de la matière (V4-258)", () => {
  const mur = [o(2, 2, "wall"), o(3, 2, "wall")];
  it("hors d'une case pleine, rien ; dedans, l'espace libre le plus proche, ni plein ni pris", () => {
    expect(sortieDeLObjet(mur, centre(0, 0), [])).toBeNull();
    expect(sortieDeLObjet([o(2, 2, "half")], centre(2, 2), [])).toBeNull();
    const sortie = sortieDeLObjet(mur, centre(2, 2), []);
    expect(sortie && caseDe(sortie)).not.toEqual({ c: 3, r: 2 });
    expect(Math.hypot(sortie!.x - centre(2, 2).x, sortie!.y - centre(2, 2).y)).toBeCloseTo(1.5);
    const prises = [centre(1, 2), centre(2, 1), centre(2, 3)];
    expect(Math.hypot(sortieDeLObjet(mur, centre(2, 2), prises)!.x - centre(2, 2).x)).toBeCloseTo(1.5);
    expect(prises).not.toContainEqual(sortieDeLObjet(mur, centre(2, 2), prises));
  });
});
