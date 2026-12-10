import { describe, expect, it } from "vitest";
import { buildHomebrewSpellEntry, type HomebrewSpellInput } from "./homebrewSpell";
import { buildHomebrewSubclassEntry } from "./homebrewSubclass";
import {
  backgroundFormValues,
  blockTypesToRemove,
  featureFormValues,
  spellFormValues,
  subclassFormValues,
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

describe("spellFormValues (V3.1-2)", () => {
  const input: HomebrewSpellInput = {
    name: "Trait de braise",
    level: 1,
    school: "Evocation",
    castingTime: "1 action",
    range: "36 m",
    components: ["V", "S", "M"],
    material: "un charbon",
    duration: "Instantanée",
    concentration: false,
    ritual: false,
    description: "Une gerbe d'étincelles.",
    pageRef: "MdJ p. 12",
    effect: { kind: "save", ability: "dex", attackRange: "ranged", formula: "3d6", damageType: "fire", onSuccess: "half" },
    scaling: [{ level: 3, formula: "5d6" }],
    classes: [{ key: "wizard", name: "Magicien" }],
  };

  it("V3.1-198 : une école stockée en français (import FR) revient en clé du schéma, sinon la version maison est refusée", () => {
    const blocs = asBlocks(buildHomebrewSpellEntry(input).blocks).map((b) =>
      b.blockType === "spell_casting" ? { ...b, data: { ...(b.data as object), school: "Enchantement" } } : b
    );
    expect(spellFormValues(blocs).school).toBe("Enchantment");
  });

  it("vérification V3.1-2 (17 nov.) : un type de dégâts stocké avec une majuscule (« Psychic ») revient en clé du schéma ; un type inconnu reste tel quel", () => {
    const avec = (type: string) =>
      asBlocks(buildHomebrewSpellEntry(input).blocks).map((b) =>
        // V4-55 : une fiche maison écrite en v1 (avant la fiche standard) se rouvre aussi ; la relecture met le type en minuscules.
        b.blockType === "effects" ? { ...b, data: { effects: [{ id: "e1", formula: { op: "dice", count: 3, faces: 6 }, save: { ability: "dex", effect_on_success: "half" }, damage_type: type }] } } : b
      );
    expect(spellFormValues(avec("Psychic")).effect?.damageType).toBe("psychic");
    expect(spellFormValues(avec("Ombre")).effect?.damageType).toBe("ombre");
  });

  it("relit exactement ce que le formulaire avait ecrit", () => {
    const values = spellFormValues(asBlocks(buildHomebrewSpellEntry(input).blocks));
    expect(values).toEqual({
      level: 1,
      school: "Evocation",
      castingTime: "Action",
      range: "36 m",
      components: ["V", "S", "M"],
      material: "un charbon",
      duration: "Instantanée",
      concentration: false,
      ritual: false,
      description: "Une gerbe d'étincelles.",
      pageRef: "MdJ p. 12",
      effect: { kind: "save", ability: "dex", attackRange: "ranged", formula: "3d6", damageType: "fire", onSuccess: "half" },
      scaling: [{ level: 3, formula: "5d6" }],
      classKeys: ["wizard"],
    });
  });

  it("relit un sort sans effet chiffre ni description", () => {
    const values = spellFormValues(
      asBlocks(buildHomebrewSpellEntry({ ...input, description: "", pageRef: "", effect: null, scaling: [], material: "", components: ["V"] }).blocks)
    );
    expect(values.effect).toBeNull();
    expect(values.description).toBe("");
    expect(values.pageRef).toBe("");
    expect(values.scaling).toEqual([]);
    expect(values.material).toBe("");
  });

  it("relit une attaque de sort", () => {
    const values = spellFormValues(
      asBlocks(buildHomebrewSpellEntry({ ...input, effect: { ...input.effect!, kind: "attack", attackRange: "melee" }, scaling: [] }).blocks)
    );
    expect(values.effect).toMatchObject({ kind: "attack", attackRange: "melee", formula: "3d6" });
  });
});

describe("subclassFormValues (V3.1-2, V4-57)", () => {
  it("relit description, page et aptitudes, ces dernières sur leurs fiches", () => {
    const { subclass, features } = buildHomebrewSubclassEntry(
      {
        name: "Serment de vengeance",
        parentClassKey: "paladin",
        description: "Un serment sombre.",
        pageRef: "",
        features: [
          { name: "Voeu d'inimitie", level: 3, description: "Avantage contre une cible.", spells: [{ key: "bane", alwaysPrepared: true }] },
          { name: "Vengeur implacable", level: 7, description: "" },
        ],
      },
      "serment-de-vengeance"
    );
    const fiches = features.map((f) => ({ entryKey: f.entry_key, name: f.name, blocks: asBlocks(f.blocks) }));
    expect(subclassFormValues(asBlocks(subclass.blocks), fiches)).toEqual({
      description: "Un serment sombre.",
      pageRef: "",
      features: [
        { name: "Voeu d'inimitie", level: 3, description: "Avantage contre une cible.", spells: [{ key: "bane", alwaysPrepared: true }] },
        { name: "Vengeur implacable", level: 7, description: "" },
      ],
    });
    // Une aptitude citée dont la fiche manque est omise.
    expect(subclassFormValues(asBlocks(subclass.blocks), fiches.slice(1)).features.map((f) => f.name)).toEqual(["Vengeur implacable"]);
  });
});

describe("subclassFormValues — sorts accordés (V3.1-203)", () => {
  it("relit les sorts d'une aptitude, préparés et gratuits ; une aptitude sans sort n'a pas la clé", () => {
    const entry = buildHomebrewSubclassEntry({
      name: "Collège de la séduction",
      parentClassKey: "bard",
      description: "",
      pageRef: "",
      features: [
        { name: "Mante de majesté", level: 6, description: "", spells: [{ key: "command", alwaysPrepared: true, freeCast: { uses: 1, refresh: "long_rest" } }] },
        { name: "Majesté souveraine", level: 14, description: "" },
      ],
    }, "college-de-la-seduction");
    const fiches = entry.features.map((f) => ({ entryKey: f.entry_key, name: f.name, blocks: asBlocks(f.blocks) }));
    expect(subclassFormValues(asBlocks(entry.subclass.blocks), fiches).features).toEqual([
      { name: "Mante de majesté", level: 6, description: "", spells: [{ key: "command", alwaysPrepared: true, freeCast: { uses: 1, refresh: "long_rest" } }] },
      { name: "Majesté souveraine", level: 14, description: "" },
    ]);
  });
});

describe("subclassFormValues — incantation d'une sous-classe (V3.1-206)", () => {
  it("écrit le bloc subclass_spellcasting et le relit ; les lignes vides sont écartées et la table triée", () => {
    const entry = buildHomebrewSubclassEntry({
      name: "Arnaqueur arcanique",
      parentClassKey: "rogue",
      description: "",
      pageRef: "",
      features: [{ name: "Sorts", level: 3, description: "" }],
      spellcasting: {
        ability: "int",
        fraction: "third",
        rows: [
          { level: 7, counts: [4, 2] },
          { level: 3, counts: [2] },
          { level: 5, counts: [0, 0] },
        ],
      },
    }, "x").subclass;
    expect(entry.blocks.find((b) => b.block_type === "subclass_spellcasting")?.data).toEqual({
      ability: "int",
      caster_weight: { fraction: "third", rounding: "down" },
      slots: [
        { level: 3, counts: [2] },
        { level: 7, counts: [4, 2] },
      ],
    });
    expect(subclassFormValues(asBlocks(entry.blocks)).spellcasting).toEqual({
      ability: "int",
      fraction: "third",
      rows: [
        { level: 3, counts: [2] },
        { level: 7, counts: [4, 2] },
      ],
    });
  });

  it("sans incantation, ni bloc ni valeur", () => {
    const entry = buildHomebrewSubclassEntry({ name: "Champion maison", parentClassKey: "fighter", description: "", pageRef: "", features: [{ name: "A", level: 3, description: "" }] }, "x").subclass;
    expect(entry.blocks.some((b) => b.block_type === "subclass_spellcasting")).toBe(false);
    expect(subclassFormValues(asBlocks(entry.blocks)).spellcasting).toBeUndefined();
  });
});

describe("subclassFormValues — liste et budget de sorts (V3.1-211)", () => {
  it("la liste et les colonnes mineurs/préparés s'écrivent et se relisent ; une ligne de budget seul garde les emplacements d'avant", () => {
    const entry = buildHomebrewSubclassEntry({
      name: "Arnaqueur arcanique",
      parentClassKey: "rogue",
      description: "",
      pageRef: "",
      features: [{ name: "Sorts", level: 3, description: "" }],
      spellcasting: {
        ability: "int",
        fraction: "third",
        spellList: "wizard",
        rows: [
          { level: 3, counts: [2], cantrips: 2, prepared: 3 },
          { level: 4, counts: [3], prepared: 4 },
          { level: 10, counts: [], cantrips: 3 },
        ],
      },
    }, "x").subclass;
    expect(entry.blocks.find((b) => b.block_type === "subclass_spellcasting")?.data).toEqual({
      ability: "int",
      caster_weight: { fraction: "third", rounding: "down" },
      spell_list: "wizard",
      slots: [
        { level: 3, counts: [2], cantrips: 2, prepared: 3 },
        { level: 4, counts: [3], prepared: 4 },
        { level: 10, counts: [3], cantrips: 3 },
      ],
    });
    expect(subclassFormValues(asBlocks(entry.blocks)).spellcasting).toEqual({
      ability: "int",
      fraction: "third",
      spellList: "wizard",
      rows: [
        { level: 3, counts: [2], cantrips: 2, prepared: 3 },
        { level: 4, counts: [3], prepared: 4 },
        { level: 10, counts: [3], cantrips: 3 },
      ],
    });
  });
});

describe("featureFormValues (V3.1-2)", () => {
  it("relit description, prerequis, modificateurs et declencheurs", () => {
    const trigger = { id: "t1", when: { event: "check_failed" }, then: [{ action: "narrate_hint", text: "Relance." }] };
    const values = featureFormValues(
      asBlocks([
        { block_type: "description", data: { segments: [{ text: "Tu as de la chance." }] } },
        { block_type: "prerequisites", data: { items: ["Niveau 4"] } },
        { block_type: "modifiers", data: { modifiers: [{ target: "ac", op: "add", value: 1 }, { target: "save.dex", op: "proficiency" }] } },
        { block_type: "triggers", data: { triggers: [trigger] } },
      ])
    );
    expect(values).toEqual({
      description: "Tu as de la chance.",
      // V4-56 : relu en condition, réécrit en clair.
      prerequisites: ["Niveau 4 ou plus"],
      modifiers: [
        { target: "ac", op: "add", value: "1" },
        { target: "save.dex", op: "proficiency", value: "1" },
      ],
      triggers: [trigger],
    });
  });

  it("V3.1-157 : une valeur en formule se relit en texte, jamais « [object Object] »", () => {
    const v = featureFormValues(
      asBlocks([
        { block_type: "description", data: { segments: [{ text: "Aura." }] } },
        { block_type: "modifiers", data: { modifiers: [{ target: "save", op: "add", value: { op: "max", args: [{ op: "num", value: 1 }, { op: "ref", name: "ability.cha" }] } }] } },
      ])
    );
    expect(v.modifiers).toEqual([{ target: "save", op: "add", value: "max(1, {ability.cha})" }]);
  });

  it("rend des listes vides pour un don sans bloc optionnel", () => {
    expect(featureFormValues(asBlocks([{ block_type: "description", data: { segments: [{ text: "Simple." }] } }]))).toEqual({
      description: "Simple.",
      prerequisites: [],
      modifiers: [],
      triggers: [],
    });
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
