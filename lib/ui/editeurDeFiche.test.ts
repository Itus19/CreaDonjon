import { describe, expect, it } from "vitest";
import { blocPourApercu, ficheVide, modifiersFusionnes, ouvrirBlocs } from "./editeurDeFiche";
import { zArmorBlockData, zWeaponBlockData } from "@/src/core/schemas/rule-blocks";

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

describe("V4-63, PR 5 : les objets", () => {
  it("une arme, une armure et un objet magique neufs sont valides tels quels", () => {
    const arme = ficheVide("weapon");
    expect(arme.map((b) => b.block_type)).toEqual(["weapon", "description"]);
    expect(zWeaponBlockData.safeParse(arme[0]!.data).success).toBe(true);
    expect(zArmorBlockData.safeParse(ficheVide("armor")[0]!.data).success).toBe(true);
    expect(ficheVide("magic_item").map((b) => [b.block_type, b.data === null])).toEqual([
      ["item_properties", false],
      ["activation", true],
      ["description", false],
    ]);
  });
  it("l'aperçu nomme les propriétés et la botte d'une arme d'après les règles du monde", () => {
    const noms = new Map([
      ["weapon-property-light", "Légère"],
      ["weapon-mastery-nick", "Coup double"],
    ]);
    const data = { category: "simple", is_ranged: false, damage: { dice: { op: "dice", count: 1, faces: 4 } }, properties: [{ kind: "rule", key: "weapon-property-light" }], mastery: { kind: "rule", key: "weapon-mastery-nick" } };
    expect(blocPourApercu("weapon", data, noms)).toMatchObject({
      properties: [{ key: "weapon-property-light", resolved_name: "Légère" }],
      mastery: { key: "weapon-mastery-nick", resolved_name: "Coup double" },
    });
  });
});
