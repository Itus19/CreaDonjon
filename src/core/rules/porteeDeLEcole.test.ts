import { describe, expect, it } from "vitest";
import { avecLaPorteeDeLEcole, bonusDePorteeDeLEcole, ecolesDuSort, porteeAllongee } from "./porteeDeLEcole";
import type { ActivationBlockData } from "../schemas/rule-blocks/playable";

const fiche = [{ modifiers: [{ target: "spell_range.school.illusion", value: 18 }] }];

describe("V4-197 — la portée allongée des sorts d'une école", () => {
  it("lit le bonus de l'école, en français comme en anglais", () => {
    expect(bonusDePorteeDeLEcole(fiche, "Illusion")).toBe(18);
    expect(bonusDePorteeDeLEcole(fiche, "illusion")).toBe(18);
    expect(bonusDePorteeDeLEcole(fiche, "Évocation")).toBe(0);
    expect(bonusDePorteeDeLEcole(fiche, null)).toBe(0);
  });

  it("allonge une portée d'au moins 3 m, jamais le contact", () => {
    expect(porteeAllongee(36, 18)).toBe(54);
    expect(porteeAllongee(3, 18)).toBe(21);
    expect(porteeAllongee(1.5, 18)).toBe(1.5);
  });

  it("recopie le bloc avec ses portées allongées, sans toucher l'original", () => {
    const bloc = { activations: [{ id: "a", targets: { kind: "creature", range: { value: 9, unit: "m" } } }] } as unknown as ActivationBlockData;
    const allonge = avecLaPorteeDeLEcole(bloc, 18);
    expect(allonge.activations[0]!.targets.range?.value).toBe(27);
    expect(bloc.activations[0]!.targets.range?.value).toBe(9);
  });
});

describe("V4-197 — un sort qui peut changer d'école", () => {
  const changeante = [...fiche, { modifiers: [{ target: "spell_school_also.convocation-de-bete.illusion", value: 1 }] }];
  it("compte aussi dans l'école que l'aptitude lui permet de prendre", () => {
    expect(ecolesDuSort(changeante, "convocation-de-bete", "Invocation")).toEqual(["conjuration", "illusion"]);
    expect(ecolesDuSort(changeante, "convocation-de-fee", "Invocation")).toEqual(["conjuration"]);
    expect(bonusDePorteeDeLEcole(changeante, "Invocation", "convocation-de-bete")).toBe(18);
  });
});
