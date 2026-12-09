import { describe, expect, it } from "vitest";
import { parseFormula } from "@/src/core/formula";
import { formuleAuNiveau, texteFormuleProfil } from "./convocation";

const mots = { niv: "niv.", refs: { spell_attack_bonus: "votre bonus d'attaque des sorts" } };

describe("les formules d'une créature convoquée, lues par une personne", () => {
  it("le niveau du sort et les opérations s'écrivent à la française", () => {
    expect(texteFormuleProfil(parseFormula("14 + {slot.level}"), mots)).toBe("14 + niv.");
    expect(texteFormuleProfil(parseFormula("50 + 10 * ({slot.level} - 5)"), mots)).toBe("50 + 10 × (niv. − 5)");
    expect(texteFormuleProfil(parseFormula("floor({slot.level} / 2)"), mots)).toBe("⌊niv. / 2⌋");
    expect(texteFormuleProfil(parseFormula("{spell_attack_bonus}"), mots)).toBe("votre bonus d'attaque des sorts");
  });

  it("des dégâts au niveau choisi", () => {
    expect(formuleAuNiveau(parseFormula("1d6 + 4 + {slot.level}"), 6, mots)).toBe("1d6 + 4 + 6");
  });
});
