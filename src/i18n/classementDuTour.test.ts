import { describe, expect, it } from "vitest";
import { decideClassement } from "@/src/core/rules/classementDuTour";
import { lectureSure } from "@/src/core/rules/intent";
import { CATALOGUE_DES_TESTS_FR } from "./testsDeLaFiche";

/**
 * V3.2-272 (ADR 0145) — le lexique français tranche ce dont il est sûr ; le
 * modèle ne classe que le reste. Le choix envoyé est celui que la barre a lu.
 */
const catalog = CATALOGUE_DES_TESTS_FR;
const lu = (text: string) => lectureSure(text, catalog);
const decide = (text: string) => {
  const l = lu(text);
  return decideClassement({ text, catalog, choice: l ? { kind: l.kind as "skill_check", actionId: l.id } : { kind: "free" } });
};

describe("une phrase claire ne part pas au modèle", () => {
  it("« je fouille la pièce » : Investigation, palier moyen", () => {
    expect(decide("je fouille la pièce")).toEqual({ kind: "test", tier: "moyen" });
    expect(lu("je fouille la pièce")).toEqual({ kind: "skill_check", id: "investigation" });
  });

  it("V4-89 — « je forge une épée longue » : une fabrication, aucun jet ni classement", () => {
    expect(decide("je forge une épée longue")).toEqual({ kind: "fabrication" });
  });
  it("« je dors huit heures » : un sommeil, aucun classement", () => {
    expect(decide("je dors huit heures")).toEqual({ kind: "sommeil" });
  });

  it("« jet d'Histoire » : la personne qui joue a choisi le test", () => {
    expect(decide("je fais un jet d'Histoire sur ce blason")).toEqual({ kind: "test", tier: "moyen" });
  });

  it("« j'escalade le mur » : Athlétisme", () => {
    expect(lu("j'escalade le mur")).toEqual({ kind: "skill_check", id: "athletics" });
  });
});

describe("une phrase ambiguë part toujours au modèle", () => {
  it("aucune lecture (« je regarde autour de moi »)", () => {
    expect(decide("je regarde autour de moi")).toEqual({ kind: "modele" });
  });

  it("un déplacement (« je marche vers le nord »)", () => {
    expect(decide("je marche vers le nord")).toEqual({ kind: "modele" });
  });

  it("deux tests possibles (« je fouille le coffre et je mens au garde »)", () => {
    expect(lu("je fouille le coffre et je mens au garde")).toBeNull();
    expect(decide("je fouille le coffre et je mens au garde")).toEqual({ kind: "modele" });
  });

  it("une parole (« je demande au tavernier s'il a vu passer quelqu'un »)", () => {
    expect(decide("je demande au tavernier s'il a vu passer quelqu'un")).toEqual({ kind: "modele" });
  });

  it("un test envoyé qui n'est pas celui de la phrase", () => {
    expect(decideClassement({ text: "je fouille la pièce", catalog, choice: { kind: "skill_check", actionId: "perception" } })).toEqual({ kind: "modele" });
  });

  it("un sommeil nié n'est pas un sommeil", () => {
    expect(decide("je ne dors pas, je veille")).toEqual({ kind: "modele" });
  });
});
