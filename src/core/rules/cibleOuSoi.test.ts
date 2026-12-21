import { describe, expect, it } from "vitest";
import { viseSoiFauteDeCible } from "./activation";

/**
 * V4-195 (Souffle du dragon) — « vous touchez une créature consentante » : le sort se donne à une autre créature,
 * et au lanceur quand personne n'est visé, même en combat (`targets.self_if_none`). Sans ce drapeau, la règle
 * d'avant : hors combat seulement (V3.1-185).
 */
describe("viseSoiFauteDeCible", () => {
  it("une cible choisie : jamais soi d'office", () => {
    expect(viseSoiFauteDeCible({ kind: "creature", self_if_none: true }, 1, true)).toBe(false);
  });
  it("personne de visé, avec le drapeau : soi, en combat comme hors combat", () => {
    expect(viseSoiFauteDeCible({ kind: "creature", self_if_none: true }, 0, true)).toBe(true);
    expect(viseSoiFauteDeCible({ kind: "creature", self_if_none: true }, 0, false)).toBe(true);
  });
  it("sans le drapeau : soi hors combat seulement, pour une créature ou un allié", () => {
    expect(viseSoiFauteDeCible({ kind: "creature" }, 0, false)).toBe(true);
    expect(viseSoiFauteDeCible({ kind: "ally" }, 0, false)).toBe(true);
    expect(viseSoiFauteDeCible({ kind: "creature" }, 0, true)).toBe(false);
    expect(viseSoiFauteDeCible({ kind: "enemy" }, 0, false)).toBe(false);
  });
});
