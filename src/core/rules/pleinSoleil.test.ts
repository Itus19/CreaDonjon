import { describe, expect, it } from "vitest";
import { enPleinSoleil, LUMIERES_DU_COMBAT, lumierePourLaVue } from "./perception";
import { jetEnSituation, modificateursDesTraits } from "./situation";

describe("V4-146 — le plein soleil à la table", () => {
  it("le plein soleil est une lumière vive pour la vue", () => {
    expect(lumierePourLaVue("sunlight")).toBe("bright");
    expect(lumierePourLaVue("dim")).toBe("dim");
    expect(lumierePourLaVue("dark")).toBe("dark");
    expect(lumierePourLaVue("inconnue")).toBe("bright");
  });

  it("seule la pastille « Plein soleil » met le combat au soleil", () => {
    expect(enPleinSoleil("sunlight")).toBe(true);
    expect(enPleinSoleil("bright")).toBe(false);
    expect(enPleinSoleil(null)).toBe(false);
    expect(LUMIERES_DU_COMBAT[0]).toBe("sunlight");
  });

  it("un kobold au soleil attaque avec le désavantage, pas en lumière vive", () => {
    const kobold = modificateursDesTraits([{ name: "Sunlight Sensitivity" }]);
    const auSoleil = jetEnSituation(kobold, ["attack", "attack.weapon"], { situations: enPleinSoleil("sunlight") ? ["in_sunlight"] : [] });
    const enLumiereVive = jetEnSituation(kobold, ["attack", "attack.weapon"], { situations: enPleinSoleil("bright") ? ["in_sunlight"] : [] });
    expect(auSoleil.avantage).toBe("disadvantage");
    expect(enLumiereVive.avantage).toBe("normal");
  });
});
