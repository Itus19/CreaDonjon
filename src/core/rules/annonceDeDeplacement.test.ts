import { describe, expect, it } from "vitest";
import { phraseDAnnonce } from "./annonceDeDeplacement";

describe("V4-147 — l'annonce d'un déplacement à la table", () => {
  it("une poussée dit la distance et le sens, loin de la source", () => {
    expect(phraseDAnnonce({ cause: "Vague tonnante", cible: "le gobelin", metres: 3, sens: "eloigner", source: "Aria" })).toBe("le gobelin recule de 3 m, à l'opposé d'Aria.");
  });
  it("« du », « de la » : le nom garde son article", () => {
    expect(phraseDAnnonce({ cause: "Poussée", cible: "Aria", metres: 3, sens: "eloigner", source: "le garde" })).toBe("Aria recule de 3 m, à l'opposé du garde.");
    expect(phraseDAnnonce({ cause: "Poussée", cible: "Aria", metres: 3, sens: "eloigner", source: "Lin" })).toBe("Aria recule de 3 m, à l'opposé de Lin.");
  });
  it("0 m : un obstacle la retient", () => {
    expect(phraseDAnnonce({ cause: "Vague tonnante", cible: "l'ogre", metres: 0, sens: "eloigner", source: "Aria" })).toBe("l'ogre bute contre un obstacle et ne bouge pas.");
  });
  it("une traction nomme qui attire, sans genre", () => {
    expect(phraseDAnnonce({ cause: "Paume", cible: "l'ogre", metres: 4.5, sens: "attirer", source: "Lin" })).toBe("Lin attire l'ogre de 4,5 m.");
  });
  it("une téléportation dit sa portée, et la note s'ajoute", () => {
    expect(phraseDAnnonce({ cause: "Foulée brumeuse", cible: "Aria", metres: 9, sens: "teleporter", note: "sans attaque d'opportunité" })).toBe("Aria se téléporte jusqu'à 9 m, vers un espace libre et visible (sans attaque d'opportunité).");
  });
});
