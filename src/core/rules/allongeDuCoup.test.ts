import { describe, expect, it } from "vitest";
import { allongeDuCoup, horsDAllonge, rayonDeLEspace } from "./allongeDuCoup";

const hache = { properties: ["heavy", "two-handed"], isRanged: false };
describe("L'allonge du coup", () => {
  it("1,50 m, 3 m avec Allonge, +3 m à son tour pour une arme lourde ou polyvalente", () => {
    expect(allongeDuCoup({ arme: { properties: [], isRanged: false }, sonTour: true, bonusASonTourM: 3 })).toBe(1.5);
    expect(allongeDuCoup({ arme: { properties: ["reach", "heavy"], isRanged: false }, sonTour: false, bonusASonTourM: 3 })).toBe(3);
    expect(allongeDuCoup({ arme: hache, sonTour: true, bonusASonTourM: 3 })).toBe(4.5);
    expect(allongeDuCoup({ arme: hache, sonTour: false, bonusASonTourM: 3 })).toBe(1.5);
  });
  it("compte la diagonale comme une case, jusqu'au bord de l'espace de la cible", () => {
    expect(horsDAllonge({ de: { x: 0, y: 0 }, vers: { x: 1.5, y: 1.5 }, allongeM: 1.5 })).toBeNull();
    expect(horsDAllonge({ de: { x: 0, y: 0 }, vers: { x: 4.5, y: 0 }, allongeM: 1.5 })).toEqual({ distanceM: 4.5, allongeM: 1.5 });
    expect(horsDAllonge({ de: { x: 0, y: 0 }, vers: { x: 2.25, y: 0 }, allongeM: 1.5, rayonCibleM: rayonDeLEspace("large") })).toBeNull();
    expect(horsDAllonge({ de: null, vers: { x: 9, y: 0 }, allongeM: 1.5 })).toBeNull();
  });
});
