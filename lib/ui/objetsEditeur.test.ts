import { describe, expect, it } from "vitest";
import { armeDepuisProposition, cleDeTypeDeDegats } from "@/lib/ui/objetsEditeur";
import type { WeaponBlockData } from "@/src/core/schemas/rule-blocks";

describe("cleDeTypeDeDegats", () => {
  it("ramène le mot du modèle à la clé du moteur", () => {
    expect(cleDeTypeDeDegats("tranchant")).toBe("slashing");
    expect(cleDeTypeDeDegats("Perforants")).toBe("piercing");
    expect(cleDeTypeDeDegats("Bludgeoning")).toBe("bludgeoning");
    expect(cleDeTypeDeDegats("nécrotique")).toBe("necrotic");
    expect(cleDeTypeDeDegats("pâte")).toBe("pâte");
  });
});

describe("armeDepuisProposition", () => {
  const avant: WeaponBlockData = {
    category: "simple",
    is_ranged: false,
    damage: { dice: { op: "dice", count: 1, faces: 4 } },
    properties: [{ kind: "rule", key: "weapon-property-light" }],
    mastery: { kind: "rule", key: "weapon-mastery-nick" },
  };
  it("remplace ce que dit la proposition et garde propriétés et botte", () => {
    const { arme, remplis } = armeDepuisProposition(avant, {
      category: "martial",
      is_ranged: false,
      damage_dice_count: 1,
      damage_dice_faces: 8,
      damage_type: "tranchant",
      versatile_dice_count: 1,
      versatile_dice_faces: 10,
      weight_lb: 3,
      cost_quantity: 15,
    });
    expect(arme).toEqual({
      ...avant,
      category: "martial",
      damage: { dice: { op: "dice", count: 1, faces: 8 }, type: "slashing" },
      versatile_damage: { op: "dice", count: 1, faces: 10 },
      weight: { value: 3, unit: "lb" },
      cost: { value: 15, unit: "gp" },
    });
    expect(remplis).toEqual(["category", "is_ranged", "damage", "versatile_damage", "weight", "cost"]);
  });
});
