import { describe, expect, it } from "vitest";
import { parseFormula } from "../formula/parser";
import { niveauDeMontee, resolveScaledFormulaText } from "./scaling";

// V4-166 : un sort mineur monte avec le niveau du personnage (Trait de feu 2d10 au niveau 5).
const traitDeFeu = { axis: "character_level" as const, base: 1, rule: null, table: { "1": "1d10", "5": "2d10", "11": "3d10", "17": "4d10" } };

describe("niveauDeMontee", () => {
  it("prend le niveau du personnage pour un axe character_level", () => {
    expect(niveauDeMontee(traitDeFeu, 0, 7)).toBe(7);
  });
  it("garde le niveau du lancer pour un axe slot_level, ou sans bloc", () => {
    expect(niveauDeMontee({ axis: "slot_level" }, 4, 9)).toBe(4);
    expect(niveauDeMontee(undefined, 2, 9)).toBe(2);
  });
});

describe("resolveScaledFormulaText, table à paliers", () => {
  const base = parseFormula("1d10");
  it("lit le palier atteint le plus haut, pas seulement une clé exacte", () => {
    expect(resolveScaledFormulaText(traitDeFeu, 5, undefined, base)).toBe("2d10");
    expect(resolveScaledFormulaText(traitDeFeu, 7, undefined, base)).toBe("2d10");
    expect(resolveScaledFormulaText(traitDeFeu, 20, undefined, base)).toBe("4d10");
  });
  it("retombe sur la formule de base sous le premier palier", () => {
    expect(resolveScaledFormulaText(traitDeFeu, 0, undefined, base)).toBe("1d10");
  });
});
