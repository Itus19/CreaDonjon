import { describe, expect, it } from "vitest";
import { reparerTexteDeCa, valeurDeClasseDArmure } from "./classeDArmure";

describe("classe d'armure d'un monstre (V6-19)", () => {
  it("lit la valeur de la liste du SRD", () => {
    expect(valeurDeClasseDArmure([{ type: "natural", value: 19 }])).toBe("19");
    expect(valeurDeClasseDArmure(12)).toBe("12");
  });

  it("répare la ligne écrite en JSON, même avec une armure détaillée", () => {
    const texte =
      'Knight — Medium humanoid, any. CA [{"type":"armor","value":18,"armor":[{"index":"plate","name":"Plate"}]}], PV 52 (8d8). FP 3.';
    expect(reparerTexteDeCa(texte)).toBe("Knight — Medium humanoid, any. CA 18, PV 52 (8d8). FP 3.");
  });

  it("laisse un texte sain ou écrit à la main", () => {
    for (const texte of ["CA 18, PV 52.", "CA [{voir la fiche}], PV 3."]) expect(reparerTexteDeCa(texte)).toBe(texte);
  });
});
