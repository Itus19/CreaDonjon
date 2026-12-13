import { describe, expect, it } from "vitest";
import { ciblesDeBenediction, desDeBenediction, marqueDeBenediction, marqueDeSanctuaire, sanctuaireDe, sansSanctuaire } from "./renfortsPnj";

/** V4-176 — les sorts de renfort qu'un PNJ lance en action bonus (Aide divine) : Bénédiction et Sanctuaire, en marques. */

describe("Bénédiction", () => {
  it("lui d'abord, puis ses alliés debout à 9 m au plus, les plus proches, trois en tout", () => {
    const allies = [
      { id: "a", pv: 5, distance: 3 },
      { id: "b", pv: 0, distance: 1 },
      { id: "c", pv: 9, distance: 12 },
      { id: "d", pv: 9, distance: null },
      { id: "e", pv: 9, distance: 1.5 },
    ];
    expect(ciblesDeBenediction("moi", allies)).toEqual(["moi", "e", "a"]);
    expect(ciblesDeBenediction("moi", [])).toEqual(["moi"]);
  });
  it("le d4 de la marque, une seule fois même sous deux Bénédictions", () => {
    expect(desDeBenediction([marqueDeBenediction("p1"), marqueDeBenediction("p2"), "prone"])).toEqual([{ count: 1, faces: 4, label: "Bénédiction" }]);
    expect(desDeBenediction(["prone"])).toEqual([]);
  });
});

describe("Sanctuaire", () => {
  it("la marque garde le lanceur et le DD", () => {
    expect(sanctuaireDe(["prone", marqueDeSanctuaire("p1", 13)])).toEqual({ lanceurId: "p1", dd: 13, marque: "sanctuaire:p1:13" });
    expect(sanctuaireDe(["prone"])).toBeNull();
  });
  it("attaquer le fait tomber", () => {
    expect(sansSanctuaire(["prone", marqueDeSanctuaire("p1", 13)])).toEqual(["sanctuaire:p1:13"]);
  });
});
