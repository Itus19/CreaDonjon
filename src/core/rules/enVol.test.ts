import { describe, expect, it } from "vitest";
import { avecHauteur, chuteALaTable, hauteurEnVol, marqueEnVol, PAS_DE_HAUTEUR } from "./enVol";

describe("V4-182 — en l'air à la table (esquisse A)", () => {
  it("la marque garde la hauteur, au demi-mètre", () => {
    expect(marqueEnVol(6)).toBe("en_vol:6");
    expect(marqueEnVol(4.4)).toBe("en_vol:4.5");
    expect(hauteurEnVol(["prone", "en_vol:7.5"])).toBe(7.5);
    expect(hauteurEnVol(["prone"])).toBeNull();
    expect(hauteurEnVol(["en_vol:abc"])).toBeNull();
    expect(hauteurEnVol(null)).toBeNull();
  });

  it("monter ou descendre remplace la marque ; à 0 m ou moins, il se pose", () => {
    expect(avecHauteur(["dodging"], 1.5)).toEqual(["dodging", "en_vol:1.5"]);
    expect(avecHauteur(["en_vol:1.5", "dodging"], 3)).toEqual(["dodging", "en_vol:3"]);
    expect(avecHauteur(["en_vol:1.5"], 0)).toEqual([]);
    expect(avecHauteur(["en_vol:1.5"], null)).toEqual([]);
    expect(PAS_DE_HAUTEUR).toBe(1.5);
  });

  it("à terre ou neutralisé en l'air : il tombe de sa hauteur, 1d6 par 3 m", () => {
    expect(chuteALaTable(["en_vol:6", "prone"])).toEqual({ metres: 6, des: 2 });
    expect(chuteALaTable(["en_vol:6", "Inconscient"])).toEqual({ metres: 6, des: 2 });
    expect(chuteALaTable(["en_vol:6", "dodging"])).toBeNull();
    expect(chuteALaTable(["prone"])).toBeNull();
    // Moins de 3 m : il tombe, sans dégâts.
    expect(chuteALaTable(["en_vol:1.5", "stunned"])).toEqual({ metres: 1.5, des: 0 });
  });
});
