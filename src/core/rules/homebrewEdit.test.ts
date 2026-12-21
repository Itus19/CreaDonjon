import { describe, expect, it } from "vitest";
import {
  backgroundFormValues,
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

describe("backgroundFormValues (V3.1-2)", () => {
  it("relit caracteristiques, competences, outil, don et equipement", () => {
    const values = backgroundFormValues(
      asBlocks([
        { block_type: "description", data: { segments: [{ text: "Une vie de guide." }] } },
        {
          block_type: "background",
          data: {
            ability_scores: ["wis", "con", "str"],
            feat: { kind: "rule", key: "magic-initiate" },
            skill_proficiencies: ["survival", "nature"],
            tool_proficiency: "Outils de cartographe",
            equipment_options: [
              { label: "A", items: [{ ref: { kind: "rule", key: "quarterstaff" }, label: "Bâton", quantity: 1 }, { label: "Corde", quantity: 2 }], gold: { value: 3, unit: "gp" } },
              { label: "B", items: [], gold: { value: 50, unit: "gp" } },
            ],
          },
        },
      ])
    );
    expect(values).toEqual({
      description: "Une vie de guide.",
      abilityScores: ["wis", "con", "str"],
      skillProficiencies: ["survival", "nature"],
      toolProficiency: "Outils de cartographe",
      featKey: "magic-initiate",
      equipmentOptions: [
        { label: "A", items: [{ key: "quarterstaff", quantity: 1 }, { key: "Corde", quantity: 2 }], gold: "3" },
        { label: "B", items: [], gold: "50" },
      ],
    });
  });

  it("rend null sans bloc background lisible", () => {
    expect(backgroundFormValues(asBlocks([]))).toBeNull();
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
