import { describe, expect, it } from "vitest";
import {
  blockTypesToRemove,
  weaponFormValues,
} from "./homebrewEdit";

const asBlocks = (blocks: { block_type: string; data: unknown }[]) => blocks.map((b) => ({ blockType: b.block_type, data: b.data }));

describe("blockTypesToRemove (V3.1-2)", () => {
  it("rend les blocs presents avant et absents maintenant", () => {
    expect(blockTypesToRemove(["description", "spell_casting", "effects"], ["spell_casting"])).toEqual(["description", "effects"]);
  });

  it("ne rend rien quand tout est garde, ou quand un bloc s'ajoute", () => {
    expect(blockTypesToRemove(["spell_casting"], ["spell_casting", "effects"])).toEqual([]);
  });

  it("ne rend chaque type qu'une fois", () => {
    expect(blockTypesToRemove(["effects", "effects"], [])).toEqual(["effects"]);
  });
});

describe("weaponFormValues (V3.1-2)", () => {
  it("relit une arme a distance polyvalente, avec poids et prix (unites du bloc)", () => {
    const values = weaponFormValues(
      asBlocks([
        { block_type: "description", data: { segments: [{ text: "Arc de frene." }] } },
        {
          block_type: "weapon",
          data: {
            category: "martial",
            is_ranged: true,
            damage: { dice: { op: "dice", count: 1, faces: 8 }, type: "piercing" },
            versatile_damage: { op: "dice", count: 1, faces: 10 },
            properties: [{ kind: "rule", key: "weapon-property-ammunition" }],
            mastery: { kind: "rule", key: "weapon-mastery-slow" },
            range: { normal: { value: 150, unit: "ft" }, long: { value: 600, unit: "ft" } },
            weight: { value: 2, unit: "lb" },
            cost: { value: 50, unit: "gp" },
          },
        },
      ])
    );
    expect(values).toEqual({
      description: "Arc de frene.",
      category: "martial",
      isRanged: true,
      diceCount: 1,
      diceFaces: 8,
      damageType: "piercing",
      versatile: { count: 1, faces: 10 },
      propertyKeys: ["weapon-property-ammunition"],
      masteryKey: "weapon-mastery-slow",
      rangeFt: { normal: 150, long: 600 },
      weightLb: 2,
      cost: { value: 50, unit: "gp" },
    });
  });

  it("rend null sans bloc weapon lisible", () => {
    expect(weaponFormValues(asBlocks([{ block_type: "weapon", data: { category: "exotic" } }]))).toBeNull();
  });
});
