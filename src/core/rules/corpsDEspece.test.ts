import { describe, expect, it } from "vitest";
import { corpsDEspece } from "./corpsDEspece";
import { zChoicesBlockData } from "../schemas/rule-blocks/choices";

describe("corpsDEspece (V4-58) : taille et vitesse d'une espèce lues par le moteur", () => {
  it("une seule taille : un modificateur `size` posé au rang de la taille, sans choix", () => {
    const r = corpsDEspece({ sizes: [{ label: "Small", range: "entre 60 cm et 90 cm" }], speed: { value: 30, unit: "ft" }, traits: [] });
    expect(r.modifiers).toEqual([
      { target: "speed", op: "set", value: 30 },
      { target: "size", op: "set", value: 1 },
    ]);
    expect(r.choices).toBeUndefined();
  });

  it("le champ `size` l'emporte sur le libellé ; un libellé français se lit aussi", () => {
    expect(corpsDEspece({ sizes: [{ label: "Taille de géant", size: "large" }], traits: [] }).modifiers).toEqual([{ target: "size", op: "set", value: 3 }]);
    expect(corpsDEspece({ sizes: [{ label: "Moyenne" }], traits: [] }).modifiers).toEqual([{ target: "size", op: "set", value: 2 }]);
  });

  it("deux tailles : un choix `size` dont chaque option pose son rang, valide pour le bloc `choices`", () => {
    const r = corpsDEspece({ sizes: [{ label: "Medium" }, { label: "Small" }], traits: [] });
    expect(r.modifiers).toEqual([]);
    expect(r.choices && zChoicesBlockData.safeParse(r.choices).success).toBe(true);
    const grant = r.choices!.grants[0];
    expect(grant.id).toBe("size");
    expect(grant.from).toMatchObject({
      kind: "option",
      options: [
        { id: "medium", label: { fr: "Moyenne", en: "Medium" }, modifiers: [{ target: "size", op: "set", value: 2 }] },
        { id: "small", label: { fr: "Petite", en: "Small" }, modifiers: [{ target: "size", op: "set", value: 1 }] },
      ],
    });
  });

  it("deux libellés de la même taille ne font pas un choix", () => {
    expect(corpsDEspece({ sizes: [{ label: "Medium" }, { label: "Moyenne" }], traits: [] }).choices).toBeUndefined();
  });

  it("une vitesse en mètres est convertie en pieds (1,5 m = 5 pieds) ; une taille illisible ne pose rien", () => {
    expect(corpsDEspece({ sizes: [{ label: "???" }], speed: { value: 10.5, unit: "m" }, traits: [] }).modifiers).toEqual([{ target: "speed", op: "set", value: 35 }]);
  });

  it("une fiche sans corps (lignage) ne pose rien", () => {
    expect(corpsDEspece({ traits: [] })).toEqual({ modifiers: [] });
    expect(corpsDEspece(undefined)).toEqual({ modifiers: [] });
  });
});
