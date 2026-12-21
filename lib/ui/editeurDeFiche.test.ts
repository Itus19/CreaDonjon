import { describe, expect, it } from "vitest";
import { ficheVide, modifiersFusionnes, ouvrirBlocs } from "./editeurDeFiche";

describe("V4-63 : les blocs ouverts d'emblée", () => {
  it("une aptitude neuve a son texte et sa carte « Ce que la règle fait », vide", () => {
    expect(ficheVide("feature").map((b) => [b.block_type, b.data === null])).toEqual([
      ["activation", true],
      ["description", false],
    ]);
  });
  it("un sort neuf ouvre ses effets entre l'incantation et le texte", () => {
    expect(ficheVide("spell").map((b) => b.block_type)).toEqual(["spell_casting", "effects", "description"]);
  });
  it("une fiche relue garde ses blocs et range le bloc ouvert à sa place", () => {
    const relue = ouvrirBlocs("feature", [
      { block_type: "description", data: { segments: [] } },
      { block_type: "custom_table", data: {} },
      { block_type: "feat", data: { category: "origin" } },
    ]);
    expect(relue.map((b) => b.block_type)).toEqual(["feat", "activation", "description", "custom_table"]);
  });
});

describe("V4-63 : le bloc `modifiers` tenu par deux cartes", () => {
  const arme = { modifiers: [], weapons: [{ key: "lame", label: "Lame" }] } as unknown as Parameters<typeof modifiersFusionnes>[0];
  it("chaque carte réécrit sa part, le reste se garde", () => {
    const liste = [{ target: "ac", op: "add" as const, value: 1 }];
    expect(modifiersFusionnes(arme, { modifiers: liste })).toEqual({ modifiers: liste, weapons: [{ key: "lame", label: "Lame" }] });
    expect(modifiersFusionnes({ modifiers: liste, auras: [] }, { auras: null })).toEqual({ modifiers: liste });
  });
  it("plus rien : le bloc s'enlève", () => {
    expect(modifiersFusionnes({ modifiers: [{ target: "ac", op: "add", value: 1 }] }, { modifiers: [] })).toBeNull();
    expect(modifiersFusionnes(null, { auras: null, patches: null })).toBeNull();
  });
});
