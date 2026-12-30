import { describe, expect, it } from "vitest";
import type { Obstacle } from "./obstaclesDuCombat";
import { MARQUE_EFFONDREE, marqueDEffondrement, seEffondreAuTourDe, zoneAppuyee } from "./toileSansAppui";

/** Un cube de 6 m centré en (6 ; 6) : il couvre les cases 2 à 5 du plan (x de 3 à 9 m). */
const cube = { centre: { x: 6, y: 6 }, size: 6 };
const vide = (k: Obstacle["k"]): Obstacle[] => {
  const out: Obstacle[] = [];
  for (let c = 0; c <= 7; c++) for (let r = 0; r <= 7; r++) out.push({ c, r, k });
  return out;
};

describe("zoneAppuyee — la toile tient à un sol, une paroi ou un mur", () => {
  it("sur un plan sans obstacle, la toile s'étend sur le sol et tient", () => {
    expect(zoneAppuyee(cube, [])).toBe(true);
  });
  it("au-dessus du vide ou de l'eau partout, sans mur ni paroi, elle s'effondre", () => {
    expect(zoneAppuyee(cube, vide("void"))).toBe(false);
    expect(zoneAppuyee(cube, vide("water"))).toBe(false);
  });
  it("une seule case de sol sous le cube suffit", () => {
    const os = vide("void").filter((o) => !(o.c === 4 && o.r === 4));
    expect(zoneAppuyee(cube, os)).toBe(true);
  });
  it("au-dessus du vide, un mur ou une paroi qui touche le cube la retient", () => {
    const mur = vide("void").map((o) => (o.c === 6 && o.r === 3 ? { ...o, k: "wall" as const } : o));
    expect(zoneAppuyee(cube, mur)).toBe(true);
    const paroi = vide("void").map((o) => (o.c === 1 && o.r === 2 ? { ...o, k: "sheer" as const } : o));
    expect(zoneAppuyee(cube, paroi)).toBe(true);
  });
  it("un mur loin du cube ne la retient pas", () => {
    const os = [...vide("void").filter((o) => !(o.c === 7 && o.r === 7)), { c: 7, r: 7, k: "wall" as const }];
    expect(zoneAppuyee(cube, os)).toBe(false);
  });
});

describe("la marque d'effondrement", () => {
  it("dit qui finit la toile au début de son prochain tour", () => {
    const m = marqueDEffondrement("ligne-1");
    expect(m.startsWith(MARQUE_EFFONDREE)).toBe(true);
    expect(seEffondreAuTourDe([m, "autre"], "ligne-1")).toBe(true);
    expect(seEffondreAuTourDe([m], "ligne-2")).toBe(false);
    expect(seEffondreAuTourDe([], "ligne-1")).toBe(false);
  });
});
