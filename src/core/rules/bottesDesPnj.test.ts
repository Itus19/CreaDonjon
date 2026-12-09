import { describe, expect, it } from "vitest";
import { botteDeLAttaque, maitriseLesArmes, modDeLAttaquePnj } from "./bottesDesPnj";

const ARMES = [
  { noms: ["Épée longue", "Longsword"], botte: "sap" },
  { noms: ["Épée courte", "Shortsword"], botte: "vex" },
  { noms: ["Arc long", "Longbow"], botte: "slow" },
  { noms: ["Arc court", "Shortbow"], botte: "vex" },
  { noms: ["Hallebarde", "Halberd"], botte: "cleave" },
  { noms: ["Lance", "Spear"], botte: "sap" },
];

describe("V4-119 — les bottes des PNJ qui ont le trait Maîtrise des armes (choix de l'auteur, 9 décembre)", () => {
  it("le trait se lit en français ou en anglais, accents ou non", () => {
    expect(maitriseLesArmes([{ name: "Maîtrise des armes" }])).toBe(true);
    expect(maitriseLesArmes([{ name: "Maitrise des armes (épée longue)" }])).toBe(true);
    expect(maitriseLesArmes([{ name: "Weapon Mastery" }])).toBe(true);
    expect(maitriseLesArmes([{ name: "Pack Tactics" }])).toBe(false);
    expect(maitriseLesArmes([])).toBe(false);
  });

  it("l'attaque nomme une arme du SRD : sa botte ; le nom le plus long l'emporte (« Épée longue » avant « Lance »)", () => {
    expect(botteDeLAttaque("Longsword", ARMES)).toBe("sap");
    expect(botteDeLAttaque("Épée longue", ARMES)).toBe("sap");
    expect(botteDeLAttaque("epee courte", ARMES)).toBe("vex");
    expect(botteDeLAttaque("Arc long", ARMES)).toBe("slow");
    expect(botteDeLAttaque("Halberd (two-handed)", ARMES)).toBe("cleave");
    // « Lance » ne se trouve pas dans « Balance » : un mot entier seulement.
    expect(botteDeLAttaque("Balance", ARMES)).toBeNull();
    expect(botteDeLAttaque("Claw", ARMES)).toBeNull();
  });

  it("le modificateur de l'arme d'un PNJ : son bonus d'attaque moins sa maîtrise (d'après son FP), jamais négatif au-delà de la fiche", () => {
    expect(modDeLAttaquePnj({ attackBonus: 5, cr: "2" })).toBe(3);
    expect(modDeLAttaquePnj({ attackBonus: 7, cr: "5" })).toBe(4);
    expect(modDeLAttaquePnj({ attackBonus: 3, cr: "1/4" })).toBe(1);
    expect(modDeLAttaquePnj({ attackBonus: 3, cr: null })).toBe(1);
  });
});
