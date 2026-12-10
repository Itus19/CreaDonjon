import { describe, expect, it } from "vitest";
import {
  validateBlockData,
  zActionsBlockData,
  zArmorBlockData,
  zBackgroundBlockData,
  zChargesBlockData,
  zClassBasicsBlockData,
  zClassProgressionBlockData,
  zConditionEffectsBlockData,
  zCustomTableBlockData,
  zDescriptionBlockData,
  zEffectsBlockData,
  zItemPropertiesBlockData,
  zPrerequisitesBlockData,
  zScalingBlockData,
  zSpellCastingBlockData,
  zSpellcastingProgressionBlockData,
  zStatBlockBlockData,
  zSubclassFeaturesBlockData,
  zSubclassSlotBlockData,
  zTraitsBlockData,
  zWeaponBlockData,
} from "./blocks";

describe("zDescriptionBlockData", () => {
  it("accepte une liste de segments", () => {
    expect(zDescriptionBlockData.parse({ segments: [{ text: "Un texte." }] })).toEqual({
      segments: [{ text: "Un texte." }],
    });
  });

  it("accepte une reference de page optionnelle (V1-D5, ruleset personnel)", () => {
    expect(zDescriptionBlockData.parse({ segments: [], page_ref: "Voir MM 2024, p. 232." })).toEqual({
      segments: [],
      page_ref: "Voir MM 2024, p. 232.",
    });
  });
});

describe("zSpellCastingBlockData (v2, V4-55)", () => {
  const boule = {
    level: 3,
    school: "Evocation",
    classes: ["sorcerer", "wizard"],
    casting_time: { unit: "action", amount: 1 },
    range: { kind: "distance", value: 45, unit: "m" },
    area: { shape: "sphere", size: 6, origin: "point" },
    components: ["V", "S", "M"],
    material: { text: "Une boulette de guano de chauve-souris et de soufre.", consumed: false },
    duration: { unit: "instantaneous" },
    concentration: false,
    ritual: false,
  };

  it("accepte une fiche d'incantation complete, champs typés en mètres", () => {
    expect(zSpellCastingBlockData.parse(boule)).toEqual(boule);
  });

  it("refuse l'ancienne forme en texte et un composant inconnu", () => {
    expect(zSpellCastingBlockData.safeParse({ ...boule, casting_time: "1 action" }).success).toBe(false);
    expect(zSpellCastingBlockData.safeParse({ ...boule, components: ["X"] }).success).toBe(false);
  });
});

describe("zEffectsBlockData (v2, charge d'effets ADR 0152)", () => {
  const dc = { op: "ref", name: "spell_save_dc" };
  const degats = { action: "deal_damage", who: "target", amount: { op: "dice", count: 8, faces: 6 }, damage_type: "fire" };

  it("accepte une sauvegarde à demi-dégâts", () => {
    const data = {
      targets: { kind: "creature" },
      effects: [{ action: "saving_throw", who: "target", ability: "dex", dc, on_fail: [degats], on_pass: [{ ...degats, amount: { op: "floor", args: [{ op: "div", args: [degats.amount, { op: "num", value: 2 }] }] } }] }],
      durable_effects: [],
      variants: null,
    };
    expect(zEffectsBlockData.safeParse(data).success).toBe(true);
  });

  it("refuse une portée ou une zone répétée dans les cibles : elles vivent dans spell_casting", () => {
    const base = { effects: [degats], durable_effects: [], variants: null };
    expect(zEffectsBlockData.safeParse({ ...base, targets: { kind: "area" } }).success).toBe(false);
    expect(zEffectsBlockData.safeParse({ ...base, targets: { kind: "creature", range: { kind: "touch" } } }).success).toBe(false);
  });
});

describe("zScalingBlockData", () => {
  it("accepte une table de paliers (cas de l'import SRD)", () => {
    const data = {
      axis: "slot_level",
      base: 2,
      rule: null,
      table: { "3": "5d4", "4": "6d4" },
    };
    expect(zScalingBlockData.parse(data)).toEqual(data);
  });

  it("accepte une regle reguliere plutot qu'une table", () => {
    const data = {
      axis: "slot_level",
      base: 3,
      rule: {
        kind: "delta_per_step",
        target: "effects.e1.damage.formula",
        per_step: { op: "dice", count: 1, faces: 6 },
      },
      table: null,
    };
    expect(zScalingBlockData.parse(data)).toEqual(data);
  });
});

describe("zClassProgressionBlockData", () => {
  it("accepte des colonnes declarees et des lignes en donnees", () => {
    const data = {
      max_level: 20,
      columns: [
        { key: "level", label: { fr: "Niveau" }, kind: "level" },
        { key: "features", label: { fr: "Aptitudes" }, kind: "grants" },
      ],
      rows: [{ level: 1, features: [{ feature: "rage" }] }],
    };
    expect(zClassProgressionBlockData.parse(data)).toEqual(data);
  });
});

describe("zCustomTableBlockData (l'echappatoire)", () => {
  it("accepte des colonnes et lignes libres", () => {
    const data = { columns: ["field", "value"], rows: [{ field: "weight", value: "2" }] };
    expect(zCustomTableBlockData.parse(data)).toEqual(data);
  });
});

describe("zWeaponBlockData", () => {
  it("accepte une dague (arme legere, finesse, lancer)", () => {
    const data = {
      category: "simple",
      is_ranged: false,
      damage: { dice: { op: "dice", count: 1, faces: 4 }, type: "piercing" },
      properties: [
        { kind: "rule", key: "weapon-property-finesse" },
        { kind: "rule", key: "weapon-property-light" },
        { kind: "rule", key: "weapon-property-thrown" },
      ],
      range: { normal: { value: 20, unit: "ft" }, long: { value: 60, unit: "ft" } },
      weight: { value: 1, unit: "lb" },
      cost: { value: 2, unit: "gp" },
    };
    expect(zWeaponBlockData.parse(data)).toEqual(data);
  });

  it("refuse une categorie inconnue", () => {
    expect(() => zWeaponBlockData.parse({ category: "legendary", is_ranged: false, damage: { dice: { op: "num", value: 1 } }, properties: [] })).toThrow();
  });
});

describe("zArmorBlockData", () => {
  it("accepte une cuirasse (armure moyenne, bonus Dex plafonne)", () => {
    const data = { category: "medium", base_ac: 14, dex_bonus: true, max_dex_bonus: 2, weight: { value: 20, unit: "lb" }, cost: { value: 400, unit: "gp" } };
    expect(zArmorBlockData.parse(data)).toEqual(data);
  });
});

describe("zItemPropertiesBlockData", () => {
  it("accepte un objet magique avec rarete et attunement", () => {
    const data = { rarity: "legendary", requires_attunement: true, category: "Wondrous Item" };
    expect(zItemPropertiesBlockData.parse(data)).toEqual(data);
  });

  it("accepte des degats avec jet de sauvegarde (Acide, DD relatif au lanceur)", () => {
    const data = {
      damage: { formula: { op: "dice" as const, count: 2, faces: 6 }, damage_type: "Acid" },
      save: { ability: "dex", dc: "8 + bonus de maitrise + modificateur de Dexterite", effect_on_success: "Aucun degat" },
    };
    expect(zItemPropertiesBlockData.parse(data)).toEqual(data);
  });

  it("accepte des degats sans jet de sauvegarde (attaque a distance, edition 5.1)", () => {
    const data = { damage: { formula: { op: "dice" as const, count: 2, faces: 6 }, damage_type: "Acid" } };
    expect(zItemPropertiesBlockData.parse(data)).toEqual(data);
  });

  it("accepte un jet de sauvegarde sans degats (Billes, DD fixe)", () => {
    const data = { save: { ability: "dex", dc: "10", effect_on_success: "Ne tombe pas a terre" } };
    expect(zItemPropertiesBlockData.parse(data)).toEqual(data);
  });
});

describe("zChargesBlockData", () => {
  it("accepte un baton avec regeneration a l'aube", () => {
    const data = { max: 7, regain: "1d6+1 a l'aube", depleted_effect: "1% de chance de se detruire par charge utilisee" };
    expect(zChargesBlockData.parse(data)).toEqual(data);
  });
});

describe("zStatBlockBlockData", () => {
  it("accepte un gobelin", () => {
    const data = {
      size: "Small",
      creature_type: "humanoid",
      alignment: "neutral evil",
      armor_class: 15,
      hit_points: 7,
      hit_dice: "2d6",
      speed: { walk: { value: 9, unit: "m" } },
      abilities: { str: 8, dex: 14, con: 10, int: 10, wis: 8, cha: 8 },
      senses: { darkvision: "60 ft.", passive_perception: "9" },
      languages: "Common, Goblin",
      challenge_rating: 0.25,
      proficiency_bonus: 2,
    };
    expect(zStatBlockBlockData.parse(data)).toEqual(data);
  });

  it("accepte un champ xp optionnel (V1-E3, injecte a la lecture depuis source_raw)", () => {
    const data = {
      size: "Small",
      creature_type: "humanoid",
      armor_class: 15,
      hit_points: 7,
      hit_dice: "2d6",
      speed: { walk: { value: 9, unit: "m" } },
      abilities: { str: 8, dex: 14, con: 10, int: 10, wis: 8, cha: 8 },
      challenge_rating: 0.25,
      proficiency_bonus: 2,
      xp: 50,
    };
    expect(zStatBlockBlockData.parse(data)).toEqual(data);
  });
});

describe("zTraitsBlockData", () => {
  it("accepte une liste d'aptitudes speciales", () => {
    const data = { traits: [{ name: "Nimble Escape", description: "The goblin can take the Disengage or Hide action as a bonus action." }] };
    expect(zTraitsBlockData.parse(data)).toEqual(data);
  });
});

describe("zActionsBlockData", () => {
  it("accepte une action d'attaque avec formule de degats", () => {
    const data = {
      actions: [
        {
          name: "Scimitar",
          description: "Melee Weapon Attack: +4 to hit, reach 5 ft., one target.",
          attack_bonus: 4,
          damage: [{ dice: { op: "add", args: [{ op: "dice", count: 1, faces: 6 }, { op: "num", value: 2 }] }, type: "slashing" }],
        },
      ],
    };
    expect(zActionsBlockData.parse(data)).toEqual(data);
  });
});

describe("zPrerequisitesBlockData", () => {
  it("V4-56 : accepte des conditions, refuse l'ancienne liste de textes (relue avant par blockVersions)", () => {
    const data = { all: [{ kind: "ability", any: [{ ability: "str", min: 13 }] }] };
    expect(zPrerequisitesBlockData.parse(data)).toEqual(data);
    expect(zPrerequisitesBlockData.safeParse({ items: ["Force 13 ou plus"] }).success).toBe(false);
  });
});

describe("zClassBasicsBlockData", () => {
  it("accepte les bases du Magicien", () => {
    const data = {
      hit_die: 6,
      saving_throw_proficiencies: ["int", "wis"],
      weapon_proficiencies: ["Daggers", "Darts", "Slings", "Quarterstaffs", "Light crossbows"],
    };
    expect(zClassBasicsBlockData.parse(data)).toEqual(data);
  });
});

describe("zSpellcastingProgressionBlockData", () => {
  it("accepte la progression d'incantation du Magicien", () => {
    const data = {
      ability: "int",
      starts_at_level: 1,
      info: [{ name: "Cantrips", description: "At 1st level, you know three cantrips of your choice." }],
    };
    expect(zSpellcastingProgressionBlockData.parse(data)).toEqual(data);
  });
});

describe("zSubclassSlotBlockData", () => {
  it("accepte le choix de tradition arcanique du Magicien", () => {
    const data = { label: "Tradition arcanique", chosen_at_level: 2, options: [{ kind: "rule", key: "evocation" }] };
    expect(zSubclassSlotBlockData.parse(data)).toEqual(data);
  });
});

describe("zBackgroundBlockData", () => {
  it("accepte l'historique Criminel", () => {
    const data = {
      ability_scores: ["dex", "con", "int"],
      feat: { kind: "rule", key: "alert" },
      skill_proficiencies: ["sleight_of_hand", "stealth"],
      tool_proficiency: "Thieves' Tools",
      equipment_options: [
        {
          label: "A",
          items: [
            { ref: { kind: "rule", key: "dagger" }, label: "Dagger", quantity: 2 },
            { ref: { kind: "rule", key: "thieves-tools" }, label: "Thieves' Tools", quantity: 1 },
          ],
          gold: { value: 16, unit: "gp" },
        },
        { label: "B", items: [], gold: { value: 50, unit: "gp" } },
      ],
    };
    expect(zBackgroundBlockData.parse(data)).toEqual(data);
  });

  it("accepte l'absence de maitrise d'outil fixe (choix libre, ex. Soldat)", () => {
    const data = {
      ability_scores: ["str", "dex", "con"],
      feat: { kind: "rule", key: "savage-attacker" },
      skill_proficiencies: ["athletics", "intimidation"],
      equipment_options: [
        { label: "A", items: [{ label: "Boîte de jeux (au choix)", quantity: 1 }], gold: { value: 14, unit: "gp" } },
        { label: "B", items: [], gold: { value: 50, unit: "gp" } },
      ],
    };
    expect(zBackgroundBlockData.parse(data)).toEqual(data);
  });
});

describe("zConditionEffectsBlockData", () => {
  it("accepte les effets d'Inconscient (V1-D7)", () => {
    const data = {
      effects: [
        { name: "Inerte", description: "Vous subissez les états À terre et Neutralisé." },
        { name: "Vitesse 0", description: "Votre Vitesse est de 0 et ne peut pas augmenter." },
      ],
    };
    expect(zConditionEffectsBlockData.parse(data)).toEqual(data);
  });
});

describe("zSubclassFeaturesBlockData", () => {
  it("accepte des renvois vers les aptitudes, non triés par niveau (V4-57)", () => {
    const data = {
      features: [
        { feature: "life-supreme-healing", level: 17 },
        { feature: "life-disciple-of-life", level: 3 },
      ],
    };
    expect(zSubclassFeaturesBlockData.parse(data)).toEqual(data);
  });

  it("refuse l'ancienne forme recopiée (nom et texte dans la sous-classe)", () => {
    expect(zSubclassFeaturesBlockData.safeParse({ features: [{ name: "Disciple de la Vie", level: 3, description: "..." }] }).success).toBe(false);
  });

  it("accepte une colonne propre et refuse une valeur hors colonne", () => {
    const data = {
      features: [{ feature: "x-des", level: 3 }],
      columns: [{ key: "des_propres", label: { fr: "Dés" }, kind: "die" as const }],
      rows: [{ level: 3, values: { des_propres: 6 } }],
    };
    expect(zSubclassFeaturesBlockData.safeParse(data).success).toBe(true);
    expect(zSubclassFeaturesBlockData.safeParse({ ...data, rows: [{ level: 3, values: { autre: 1 } }] }).success).toBe(false);
  });
});

describe("validateBlockData", () => {
  it("route vers le bon schema selon block_type", () => {
    expect(() => validateBlockData("description", { segments: [] })).not.toThrow();
    expect(() => validateBlockData("description", { segments: "pas un tableau" })).toThrow();
  });
});
