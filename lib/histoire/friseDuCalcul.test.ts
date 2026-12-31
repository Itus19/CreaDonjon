import { describe, expect, it } from "vitest";
import { casesDeLaFrise, suivre } from "./friseDuCalcul";

const av = (siecle: number, f: number, g: number, c: number, x: number) => ({ type: "avancement" as const, siecle, sur: 4, annee: siecle * 100 - 1, compteParFamille: { fondations: f, guerres: g, chutes: c, fleaux: x } });

describe("casesDeLaFrise (V3.2-197)", () => {
  it("une case par siècle ; les siècles pas encore vécus restent vides", () => {
    const cases = casesDeLaFrise([av(1, 10, 0, 0, 2)]);
    expect(cases).toHaveLength(4);
    expect(cases[0]!.comptes).toEqual({ fondations: 10, guerres: 0, chutes: 0, fleaux: 2 });
    expect(cases.slice(1).every((c) => c.comptes === null)).toBe(true);
  });

  it("chaque case montre son seul siècle, en hauteurs relatives au siècle le plus chargé", () => {
    const cases = casesDeLaFrise([av(1, 10, 0, 0, 2), av(2, 12, 3, 1, 2)]);
    expect(cases[1]!.comptes).toEqual({ fondations: 2, guerres: 3, chutes: 1, fleaux: 0 });
    expect(cases[0]!.hauteurs).toEqual({ fondations: 83.3, guerres: 0, chutes: 0, fleaux: 16.7 });
    expect(Object.values(cases[1]!.hauteurs).reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(100);
  });

  it("rien reçu : pas de case", () => {
    expect(casesDeLaFrise([])).toEqual([]);
  });

  it("V4-266 : une histoire rejouée repart d'une frise vide", () => {
    const premier = suivre(suivre([], av(1, 10, 0, 0, 2)), av(2, 12, 3, 1, 2));
    expect(premier).toHaveLength(2);
    const second = suivre(premier, { ...av(1, 4, 0, 0, 0), essai: 2 });
    expect(second).toHaveLength(1);
    expect(suivre(second, { ...av(2, 5, 0, 0, 0), essai: 2 })).toHaveLength(2);
  });
});
