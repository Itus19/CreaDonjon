import { describe, expect, it } from "vitest";
import { resolveChoices, type ChoiceSource, type FeatChoiceData } from "./choices";
import { characterSheet, type CharacterBuild, type ResolvedRuleset } from "./sheet";
import { zChoicesBlockData, type ChoiceGrant } from "../schemas/rule-blocks/choices";

/** Les choix tels que `data/srd/choices-2024.json` les saisit, réduits à ce que chaque test lit. */
const MAGIC_INITIATE_GRANTS: ChoiceGrant[] = [
  {
    id: "list",
    label: { fr: "Liste de sorts" },
    from: {
      kind: "option",
      options: (["cleric", "druid", "wizard"] as const).map((list) => ({
        id: list,
        label: { fr: list },
        grants: [
          { id: "cantrips", label: { fr: "Sorts mineurs" }, count: 2, from: { kind: "spell", list, level: 0 } },
          {
            id: "spell",
            label: { fr: "Sort de niveau 1" },
            from: { kind: "spell", list, level: 1, always_prepared: true, free_cast: { uses: 1, refresh: "long_rest" } },
          },
        ],
      })),
    },
  },
  { id: "ability", label: { fr: "Caractéristique d'incantation" }, from: { kind: "ability", options: ["int", "wis", "cha"], spellcasting: true } },
];

const LINEAGE_FREE_CAST = { uses: 1, refresh: "long_rest" } as const;
const ELVEN_LINEAGE_GRANTS: ChoiceGrant[] = [
  {
    id: "lineage",
    label: { fr: "Lignage elfique" },
    from: {
      kind: "option",
      options: [
        {
          id: "drow",
          label: { fr: "Drow" },
          spells: [
            { key: "dancing-lights" },
            { key: "faerie-fire", at_level: 3, always_prepared: true, free_cast: LINEAGE_FREE_CAST },
            { key: "darkness", at_level: 5, always_prepared: true, free_cast: LINEAGE_FREE_CAST },
          ],
        },
        {
          id: "wood-elf",
          label: { fr: "Elfe sylvestre" },
          modifiers: [{ target: "speed", op: "add", value: 5 }],
          spells: [{ key: "druidcraft" }],
        },
      ],
    },
  },
  { id: "ability", label: { fr: "Caractéristique d'incantation" }, from: { kind: "ability", options: ["int", "wis", "cha"], spellcasting: true } },
];

const SKILLED: FeatChoiceData = {
  key: "skilled",
  label: "Doué",
  category: "origin",
  modifiers: [],
  grants: [{ id: "proficiencies", label: { fr: "Compétences ou outils" }, count: 3, from: { kind: "skill", tools: true } }],
};
const ALERT: FeatChoiceData = { key: "alert", label: "Vigilant", category: "origin", modifiers: [{ target: "initiative", op: "add", value: 2 }], grants: [] };
const ARCHERY: FeatChoiceData = { key: "archery", label: "Archerie", category: "fighting-style", modifiers: [], grants: [] };
const MAGIC_INITIATE: FeatChoiceData = { key: "magic-initiate", label: "Initié à la magie", category: "origin", modifiers: [], grants: MAGIC_INITIATE_GRANTS };

const SPELLS = {
  guidance: { level: 0, lists: ["cleric", "druid"] },
  "sacred-flame": { level: 0, lists: ["cleric"] },
  bless: { level: 1, lists: ["cleric", "paladin"] },
  "magic-missile": { level: 1, lists: ["sorcerer", "wizard"] },
};

const versatile: ChoiceSource = {
  key: "versatile",
  label: "Polyvalent",
  layer: 2,
  grants: [{ id: "feat", label: { fr: "Don d'origine" }, from: { kind: "feat", category: "origin" } }],
};

function sheetAt(level: number, features: ReturnType<typeof resolveChoices>["features"]) {
  const ruleset: ResolvedRuleset = {
    classes: { wizard: { key: "wizard", label: "Magicien", hitDie: 6, savingThrowProficiencies: [] } },
    features: Object.fromEntries(features.map((f) => [f.key, f])),
  };
  const build: CharacterBuild = {
    species: "elf",
    classes: [{ key: "wizard", level }],
    abilities: { assigned: { str: 10, dex: 10, con: 10, int: 16, wis: 12, cha: 14 } },
    featureKeys: features.map((f) => f.key),
  };
  return characterSheet(build, ruleset, [], []);
}

describe("le bloc choices", () => {
  it("valide les choix saisis pour Initié à la magie et le lignage elfique", () => {
    expect(zChoicesBlockData.safeParse({ grants: MAGIC_INITIATE_GRANTS }).success).toBe(true);
    expect(zChoicesBlockData.safeParse({ grants: ELVEN_LINEAGE_GRANTS }).success).toBe(true);
  });
  it("refuse deux choix au même identifiant (la clé stockée serait ambiguë)", () => {
    const dup = { grants: [MAGIC_INITIATE_GRANTS[1], MAGIC_INITIATE_GRANTS[1]] };
    expect(zChoicesBlockData.safeParse(dup).success).toBe(false);
  });
  it("refuse un genre de choix inconnu", () => {
    const bad = { grants: [{ id: "x", label: { fr: "x" }, from: { kind: "wish" } }] };
    expect(zChoicesBlockData.safeParse(bad).success).toBe(false);
  });
});

describe("Initié à la magie (V3.1-116, critère 1)", () => {
  const source: ChoiceSource = { key: "magic-initiate", label: "Initié à la magie", layer: 5, grants: MAGIC_INITIATE_GRANTS };

  it("sans réponse : la liste et la caractéristique sont à choisir, pas encore les sorts", () => {
    const r = resolveChoices({ sources: [source], choices: {}, characterLevel: 1 });
    expect(r.open.map((c) => c.key)).toEqual(["magic-initiate.list", "magic-initiate.ability"]);
    expect(r.features).toEqual([]);
  });

  it("la liste choisie ouvre ses sorts ; les sorts choisis deviennent des sorts de la fiche", () => {
    const choices = {
      "magic-initiate.list": ["cleric"],
      "magic-initiate.list.cleric.cantrips": ["guidance", "sacred-flame"],
      "magic-initiate.list.cleric.spell": ["bless"],
      "magic-initiate.ability": ["wis"],
    };
    const r = resolveChoices({ sources: [source], choices, characterLevel: 1, spells: SPELLS });
    expect(r.open.map((c) => c.key)).toEqual([
      "magic-initiate.list",
      "magic-initiate.list.cleric.cantrips",
      "magic-initiate.list.cleric.spell",
      "magic-initiate.ability",
    ]);
    const sheet = sheetAt(1, r.features);
    expect(sheet.grantedSpells.map((s) => [s.key, s.ability])).toEqual([
      ["guidance", "wis"],
      ["sacred-flame", "wis"],
      ["bless", "wis"],
    ]);
    const bless = sheet.grantedSpells.find((s) => s.key === "bless")!;
    expect(bless.alwaysPrepared).toBe(true);
    expect(bless.freeCast).toEqual({ uses: 1, refresh: "long_rest" });
    // 8 + maîtrise 2 + Sagesse +1
    expect(bless.saveDc).toBe(11);
    expect(bless.attackBonus).toBe(3);
  });

  it("un sort hors de la liste ou du niveau est écarté quand le catalogue des sorts est connu", () => {
    const choices = {
      "magic-initiate.list": ["cleric"],
      "magic-initiate.list.cleric.cantrips": ["guidance", "bless"],
      "magic-initiate.list.cleric.spell": ["magic-missile"],
      "magic-initiate.ability": ["wis"],
    };
    const r = resolveChoices({ sources: [source], choices, characterLevel: 1, spells: SPELLS });
    expect(sheetAt(1, r.features).grantedSpells.map((s) => s.key)).toEqual(["guidance"]);
  });

  it("une liste imposée (historique Acolyte) compte comme choisie et le reste", () => {
    const r = resolveChoices({
      sources: [source],
      choices: { "magic-initiate.list": ["wizard"] },
      presets: { "magic-initiate.list": ["cleric"] },
      characterLevel: 1,
    });
    const list = r.open.find((c) => c.key === "magic-initiate.list")!;
    expect(list.chosen).toEqual(["cleric"]);
    expect(list.preset).toBe(true);
    expect(r.open.some((c) => c.key === "magic-initiate.list.cleric.cantrips")).toBe(true);
  });
});

describe("Lignage elfique Drow (V3.1-116, critère 2)", () => {
  const source: ChoiceSource = { key: "elven-lineage", label: "Lignage elfique", layer: 2, grants: ELVEN_LINEAGE_GRANTS };
  const choices = { "elven-lineage.lineage": ["drow"], "elven-lineage.ability": ["cha"] };

  it("niveau 1 : le sort mineur ; niveau 3 : Lueurs féeriques ; niveau 5 : Ténèbres", () => {
    const r = resolveChoices({ sources: [source], choices, characterLevel: 1 });
    expect(sheetAt(1, r.features).grantedSpells.map((s) => s.key)).toEqual(["dancing-lights"]);
    expect(sheetAt(3, r.features).grantedSpells.map((s) => s.key)).toEqual(["dancing-lights", "faerie-fire"]);
    expect(sheetAt(5, r.features).grantedSpells.map((s) => s.key)).toEqual(["dancing-lights", "faerie-fire", "darkness"]);
  });

  it("la caractéristique d'incantation est choisie une fois et sert à tous les sorts du lignage", () => {
    const r = resolveChoices({ sources: [source], choices, characterLevel: 5 });
    const spells = sheetAt(5, r.features).grantedSpells;
    expect(spells.every((s) => s.ability === "cha")).toBe(true);
    // 8 + maîtrise 3 + Charisme +2
    expect(spells[0].saveDc).toBe(13);
  });

  it("sans caractéristique choisie, les sorts sont là mais sans DD", () => {
    const r = resolveChoices({ sources: [source], choices: { "elven-lineage.lineage": ["drow"] }, characterLevel: 1 });
    const [spell] = sheetAt(1, r.features).grantedSpells;
    expect(spell.ability).toBeUndefined();
    expect(spell.saveDc).toBeUndefined();
  });

  it("l'option choisie porte ses modificateurs : l'elfe sylvestre gagne 1,5 m de vitesse", () => {
    const r = resolveChoices({ sources: [source], choices: { "elven-lineage.lineage": ["wood-elf"] }, characterLevel: 1 });
    expect(sheetAt(1, r.features).speed.value).toBe(35);
  });

  it("une option inconnue ne produit rien", () => {
    const r = resolveChoices({ sources: [source], choices: { "elven-lineage.lineage": ["deep-gnome"] }, characterLevel: 1 });
    expect(r.features).toEqual([]);
    expect(r.open.find((c) => c.key === "elven-lineage.lineage")!.chosen).toEqual([]);
  });
});

describe("Polyvalent : un don au choix, et sa cascade", () => {
  const feats = { skilled: SKILLED, alert: ALERT, archery: ARCHERY, "magic-initiate": MAGIC_INITIATE };

  it("le don choisi ouvre ses propres choix, sous une clé qui le nomme", () => {
    const r = resolveChoices({ sources: [versatile], choices: { "versatile.feat": ["skilled"] }, characterLevel: 1, feats });
    expect(r.open.map((c) => c.key)).toEqual(["versatile.feat", "versatile.feat.skilled.proficiencies"]);
    // Le don choisi figure parmi les traits, même sans effet chiffré.
    expect(r.features.map((f) => f.label)).toEqual(["Doué"]);
  });

  it("Doué : les compétences choisies sont maîtrisées, l'outil va aux maîtrises", () => {
    const r = resolveChoices({
      sources: [versatile],
      choices: { "versatile.feat": ["skilled"], "versatile.feat.skilled.proficiencies": ["stealth", "animal-handling", "thieves-tools"] },
      characterLevel: 1,
      feats,
    });
    const sheet = sheetAt(1, r.features);
    expect(sheet.skills.stealth.proficiency).toBe("proficient");
    expect(sheet.skills.animal_handling.proficiency).toBe("proficient");
    expect(r.tools).toEqual([{ key: "thieves-tools", source: "Doué" }]);
  });

  it("le don choisi porte ses modificateurs", () => {
    const r = resolveChoices({ sources: [versatile], choices: { "versatile.feat": ["alert"] }, characterLevel: 1, feats });
    expect(r.features.map((f) => f.label)).toEqual(["Vigilant"]);
    expect(r.features[0].modifiers[0]).toMatchObject({ target: "initiative", value: 2, layer: 5 });
  });

  it("un don d'une autre catégorie, ou inconnu, est écarté", () => {
    for (const feat of ["archery", "wish"]) {
      const r = resolveChoices({ sources: [versatile], choices: { "versatile.feat": [feat] }, characterLevel: 1, feats });
      expect(r.features).toEqual([]);
      expect(r.open).toHaveLength(1);
    }
  });

  it("Initié à la magie choisi par Polyvalent : la cascade complète", () => {
    const r = resolveChoices({
      sources: [versatile],
      choices: {
        "versatile.feat": ["magic-initiate"],
        "versatile.feat.magic-initiate.list": ["cleric"],
        "versatile.feat.magic-initiate.list.cleric.spell": ["bless"],
        "versatile.feat.magic-initiate.ability": ["int"],
      },
      characterLevel: 1,
      feats,
      spells: SPELLS,
    });
    expect(sheetAt(1, r.features).grantedSpells).toEqual([expect.objectContaining({ key: "bless", ability: "int" })]);
  });
});

describe("sorts accordés d'office par une fiche (V4-58, fiche de lignage)", () => {
  const drow: ChoiceSource = {
    key: "elven-lineage-drow",
    label: "Drow",
    layer: 2,
    origin: "species",
    grants: [{ id: "ability", label: { fr: "Caractéristique d'incantation" }, from: { kind: "ability", options: ["int", "wis", "cha"], spellcasting: true } }],
    grantedSpells: [
      { key: "dancing-lights" },
      { key: "faerie-fire", at_level: 3, always_prepared: true, free_cast: { uses: 1, refresh: "long_rest" } },
      { key: "darkness", at_level: 5, always_prepared: true, free_cast: { uses: 1, refresh: "long_rest" } },
    ],
  };

  it("prennent la caractéristique d'incantation choisie sur la même fiche, et s'ouvrent par niveau", () => {
    const r = resolveChoices({ sources: [drow], choices: { "elven-lineage-drow.ability": ["cha"] }, characterLevel: 3 });
    expect(r.features.map((f) => f.key)).toEqual(["spells:elven-lineage-drow"]);
    expect(sheetAt(3, r.features).grantedSpells).toEqual([
      expect.objectContaining({ key: "dancing-lights", ability: "cha" }),
      expect.objectContaining({ key: "faerie-fire", ability: "cha", freeCast: { uses: 1, refresh: "long_rest" } }),
    ]);
  });

  it("sans caractéristique choisie, les sorts sont là mais sans DD", () => {
    const r = resolveChoices({ sources: [drow], choices: {}, characterLevel: 1 });
    expect(sheetAt(1, r.features).grantedSpells).toEqual([expect.objectContaining({ key: "dancing-lights" })]);
    expect(sheetAt(1, r.features).grantedSpells[0].ability).toBeUndefined();
  });
});

describe("ce que la résolution n'invente pas", () => {
  it("une fiche sans choix n'ajoute rien à faire (V3.1-116, critère 3)", () => {
    const r = resolveChoices({ sources: [{ key: "darkvision", label: "Vision dans le noir", layer: 2, grants: [] }], choices: {}, characterLevel: 1 });
    expect(r).toEqual({ open: [], features: [], tools: [], languages: [], proficientSkills: [] });
  });

  it("un choix ouvert à un niveau plus haut n'apparaît pas avant", () => {
    const grants: ChoiceGrant[] = [{ id: "late", label: { fr: "Plus tard" }, at_level: 3, from: { kind: "skill" } }];
    const source: ChoiceSource = { key: "x", label: "X", layer: 3, grants };
    expect(resolveChoices({ sources: [source], choices: {}, characterLevel: 2 }).open).toEqual([]);
    expect(resolveChoices({ sources: [source], choices: {}, characterLevel: 3 }).open).toHaveLength(1);
  });

  it("garde au plus `count` valeurs, sans doublon, et écarte une compétence hors des options", () => {
    const grants: ChoiceGrant[] = [{ id: "skills", label: { fr: "Sens aiguisés" }, from: { kind: "skill", options: ["insight", "perception", "survival"] } }];
    const source: ChoiceSource = { key: "keen-senses", label: "Sens aiguisés", layer: 2, grants };
    const r = resolveChoices({ sources: [source], choices: { "keen-senses.skills": ["arcana", "perception", "perception", "survival"] }, characterLevel: 1 });
    expect(r.open[0].chosen).toEqual(["perception"]);
    expect(r.features[0].modifiers.map((m) => m.target)).toEqual(["skill.perception"]);
  });

  it("une réponse qui n'est pas un tableau de textes compte comme absente", () => {
    const grants: ChoiceGrant[] = [{ id: "skills", label: { fr: "Compétent" }, from: { kind: "skill" } }];
    const r = resolveChoices({ sources: [{ key: "skillful", label: "Compétent", layer: 2, grants }], choices: { "skillful.skills": "stealth" }, characterLevel: 1 });
    expect(r.open[0].chosen).toEqual([]);
  });

  it("les langues choisies sont rendues avec leur source", () => {
    const grants: ChoiceGrant[] = [{ id: "languages", label: { fr: "Langues" }, count: 2, from: { kind: "language" } }];
    const r = resolveChoices({ sources: [{ key: "bg", label: "Sage", layer: 4, grants }], choices: { "bg.languages": ["elvish", "dwarvish"] }, characterLevel: 1 });
    expect(r.languages).toEqual([
      { key: "elvish", source: "Sage" },
      { key: "dwarvish", source: "Sage" },
    ]);
  });
});

describe("le pont vers les écrans existants", () => {
  it("Compétent et Sens aiguisés gardent leur clé et leurs options", async () => {
    const { simpleGrantChoices } = await import("./choices");
    const sources: ChoiceSource[] = [
      { key: "skillful", label: "Compétent", layer: 2, grants: [{ id: "skills", label: { fr: "Compétent" }, from: { kind: "skill" } }] },
      { key: "keen-senses", label: "Sens aiguisés", layer: 2, grants: [{ id: "skills", label: { fr: "Sens aiguisés" }, from: { kind: "skill", options: ["insight", "animal-handling"] } }] },
      { key: "versatile", label: "Polyvalent", layer: 2, grants: [{ id: "feat", label: { fr: "Don" }, from: { kind: "feat" } }] },
    ];
    const views = simpleGrantChoices(sources, 1, ["elvish"]);
    expect(views.map((v) => v.id)).toEqual(["skillful.skills", "keen-senses.skills"]);
    expect(views[0].options).toHaveLength(18);
    expect(views[1].options).toEqual(["insight", "animal_handling"]);
  });
});

describe("Expertise : un choix parmi les compétences déjà maîtrisées (V3.1-49)", () => {
  const EXPERTISE: ChoiceSource = {
    key: "rogue-expertise",
    label: "Expertise",
    layer: 3,
    origin: "class",
    classKey: "rogue",
    grants: [
      { id: "skills", label: { fr: "Expertise" }, count: 2, from: { kind: "skill", expertise: true } },
      { id: "skills-6", label: { fr: "Expertise (niveau 6)" }, count: 2, at_level: 6, from: { kind: "skill", expertise: true } },
    ],
  };
  const maitrise = (skill: string) => ({
    key: `p:${skill}`,
    label: "Roublard",
    source: "class:rogue",
    modifiers: [{ target: `skill.${skill}`, op: "proficiency" as const, layer: 3 as const, source: "class:rogue", label: "Roublard" }],
  });

  it("le bloc accepte le drapeau `expertise`", () => {
    expect(zChoicesBlockData.parse({ grants: EXPERTISE.grants }).grants[0].from).toEqual({ kind: "skill", expertise: true });
  });

  it("sans compétence maîtrisée, rien n'est retenu : l'expertise attend les compétences", () => {
    const r = resolveChoices({ sources: [EXPERTISE], choices: { "rogue-expertise.skills": ["stealth", "perception"] }, characterLevel: 1, classLevels: { rogue: 1 }, otherFeatures: [] });
    expect(r.open.find((c) => c.key === "rogue-expertise.skills")?.chosen).toEqual([]);
    expect(r.proficientSkills).toEqual([]);
    expect(r.features.flatMap((f) => f.modifiers)).toEqual([]);
  });

  it("une compétence maîtrisée ailleurs est retenue et devient une expertise ; une autre est écartée", () => {
    const r = resolveChoices({
      sources: [EXPERTISE],
      choices: { "rogue-expertise.skills": ["stealth", "perception"] },
      characterLevel: 1,
      classLevels: { rogue: 1 },
      otherFeatures: [maitrise("stealth")],
    });
    expect(r.open.find((c) => c.key === "rogue-expertise.skills")?.chosen).toEqual(["stealth"]);
    expect(r.proficientSkills).toEqual(["stealth"]);
    expect(r.features.flatMap((f) => f.modifiers)).toEqual([expect.objectContaining({ target: "skill.stealth", op: "expertise" })]);
  });

  it("une compétence maîtrisée par un AUTRE choix compte, quel que soit l'ordre des fiches", () => {
    const competent: ChoiceSource = { key: "skillful", label: "Compétent", layer: 2, origin: "species", grants: [{ id: "skills", label: { fr: "Compétent" }, from: { kind: "skill" } }] };
    const r = resolveChoices({
      sources: [EXPERTISE, competent],
      choices: { "rogue-expertise.skills": ["insight"], "skillful.skills": ["insight"] },
      characterLevel: 1,
      classLevels: { rogue: 1 },
      otherFeatures: [],
    });
    expect(r.open.find((c) => c.key === "rogue-expertise.skills")?.chosen).toEqual(["insight"]);
  });

  it("le second choix n'apparaît qu'au niveau 6 de roublard", () => {
    const r1 = resolveChoices({ sources: [EXPERTISE], choices: {}, characterLevel: 6, classLevels: { rogue: 5 }, otherFeatures: [] });
    expect(r1.open.map((c) => c.key)).toEqual(["rogue-expertise.skills"]);
    const r6 = resolveChoices({ sources: [EXPERTISE], choices: {}, characterLevel: 6, classLevels: { rogue: 6 }, otherFeatures: [] });
    expect(r6.open.map((c) => c.key)).toEqual(["rogue-expertise.skills", "rogue-expertise.skills-6"]);
  });

  it("sans `otherFeatures` (appelant qui ne les connaît pas), l'expertise est prise telle quelle", () => {
    const r = resolveChoices({ sources: [EXPERTISE], choices: { "rogue-expertise.skills": ["stealth"] }, characterLevel: 1, classLevels: { rogue: 1 } });
    expect(r.open.find((c) => c.key === "rogue-expertise.skills")?.chosen).toEqual(["stealth"]);
  });
});

describe("le niveau et la classe d'un choix ouvert (V3.1-51)", () => {
  it("un choix porte le niveau qui l'ouvre et la classe de sa fiche ; un choix imbriqué hérite de son parent", () => {
    const expertise: ChoiceSource = {
      key: "rogue-expertise",
      label: "Expertise",
      layer: 3,
      origin: "class",
      classKey: "rogue",
      grants: [
        { id: "skills", label: { fr: "Expertise" }, count: 2, from: { kind: "skill", expertise: true } },
        { id: "skills-6", label: { fr: "Expertise (6)" }, count: 2, at_level: 6, from: { kind: "skill", expertise: true } },
      ],
    };
    const lignage: ChoiceSource = { key: "elven-lineage", label: "Lignage", layer: 2, origin: "species", grants: ELVEN_LINEAGE_GRANTS };
    const r = resolveChoices({ sources: [expertise, lignage], choices: {}, characterLevel: 6, classLevels: { rogue: 6 } });
    expect(r.open.map((c) => [c.key, c.atLevel, c.classKey ?? null])).toEqual([
      ["rogue-expertise.skills", 1, "rogue"],
      ["rogue-expertise.skills-6", 6, "rogue"],
      ["elven-lineage.lineage", 1, null],
      ["elven-lineage.ability", 1, null],
    ]);
  });
});

describe("V4-56 — prérequis, reprise et hausse de caractéristique d'un don", () => {
  const LUTTEUR: FeatChoiceData = {
    key: "grappler",
    label: "Lutteur",
    category: "general",
    modifiers: [],
    prerequisites: [
      { kind: "level", min: 4 },
      { kind: "ability", any: [{ ability: "str", min: 13 }, { ability: "dex", min: 13 }] },
    ],
    grants: [{ id: "ability", label: { fr: "Hausse" }, from: { kind: "ability", options: ["str", "dex"], increase: { amount: 1 } } }],
  };
  const FAVEUR: FeatChoiceData = {
    key: "boon-of-fate",
    label: "Faveur du destin",
    category: "epic-boon",
    modifiers: [],
    prerequisites: [{ kind: "level", min: 19 }],
    grants: [{ id: "ability", label: { fr: "Hausse" }, from: { kind: "ability", increase: { amount: 1, max: 30 } } }],
  };
  const DOUE: FeatChoiceData = { ...SKILLED, repeatable: {} };
  const INITIE: FeatChoiceData = { ...MAGIC_INITIATE, repeatable: { distinct_choice: "list" } };
  const feats = { grappler: LUTTEUR, "boon-of-fate": FAVEUR, skilled: DOUE, alert: ALERT, "magic-initiate": INITIE };
  const niveau: (n: number) => ChoiceSource = (n) => ({ key: `fighter.l${n}`, label: `Guerrier ${n}`, layer: 5, grants: [{ id: "feat", label: { fr: "Don" }, from: { kind: "feat" } }] });
  const facts = (str: number, dex: number, level = 4) => ({
    level,
    scores: { str, dex, con: 12, int: 10, wis: 10, cha: 10 },
    capabilities: new Set<never>(),
    armorTrainings: new Set<never>(),
  });

  it("refuse un don dont un prérequis manque, et dit lequel", () => {
    const r = resolveChoices({ sources: [niveau(4)], choices: { "fighter.l4.feat": ["boon-of-fate"] }, characterLevel: 4, feats, prerequisiteFacts: facts(14, 10) });
    const choix = r.open.find((c) => c.key === "fighter.l4.feat")!;
    expect(choix.chosen).toEqual([]);
    expect(choix.refused).toEqual([{ value: "boon-of-fate", reasons: ["Prérequis : Niveau 19 ou plus (niveau 4)"] }]);
  });

  it("juge la caractéristique sans la hausse que le don donne lui-même", () => {
    // Force 13 sur la fiche, dont +1 de Lutteur : 12 avant le don, refusé.
    const choices = { "fighter.l4.feat": ["grappler"], "fighter.l4.feat.grappler.ability": ["str"] };
    const refuse = resolveChoices({ sources: [niveau(4)], choices, characterLevel: 4, feats, prerequisiteFacts: facts(13, 10) });
    expect(refuse.open[0].chosen).toEqual([]);
    const accepte = resolveChoices({ sources: [niveau(4)], choices, characterLevel: 4, feats, prerequisiteFacts: facts(14, 10) });
    expect(accepte.open[0].chosen).toEqual(["grappler"]);
  });

  it("verse la hausse en modificateur de couche 5, avec son plafond relevé", () => {
    const r = resolveChoices({ sources: [niveau(19)], choices: { "fighter.l19.feat": ["boon-of-fate"], "fighter.l19.feat.boon-of-fate.ability": ["str"] }, characterLevel: 19, feats });
    const hausse = r.features.flatMap((f) => f.modifiers).find((m) => m.target === "ability.str");
    expect(hausse).toMatchObject({ op: "add", value: 1, layer: 5, cap: 30 });
  });

  it("V4-133 : un don choisi qui joue quelque chose figure aussi sous sa propre clé, sans compter deux fois ses modificateurs", () => {
    const activation = { activations: [], durable_effects: [] };
    const resources = [{ key: "boon-of-fate", label: { fr: "Destin aiguillé" }, max: { op: "num" as const, value: 1 }, recharge: "short_rest" as const }];
    const avecJeu = { ...feats, "boon-of-fate": { ...FAVEUR, activation, resources } };
    const r = resolveChoices({ sources: [niveau(19)], choices: { "fighter.l19.feat": ["boon-of-fate"], "fighter.l19.feat.boon-of-fate.ability": ["str"] }, characterLevel: 19, feats: avecJeu });
    const propre = r.features.find((f) => f.key === "boon-of-fate");
    expect(propre).toMatchObject({ label: "Faveur du destin", source: "fighter.l19.feat.boon-of-fate", modifiers: [], activation, resources });
    expect(r.features.flatMap((f) => f.modifiers).filter((m) => m.target === "ability.str")).toHaveLength(1);
  });

  it("V4-136 : une Manifestation occulte en demande une autre, prise plus tôt, et un niveau d'occultiste", () => {
    const PACTE: FeatChoiceData = { key: "pact-of-the-blade", label: "Pacte de la lame", category: "eldritch-invocation", modifiers: [], grants: [] };
    const SOIF: FeatChoiceData = {
      key: "thirsting-blade",
      label: "Lame assoiffée",
      category: "eldritch-invocation",
      modifiers: [],
      prerequisites: [{ kind: "class_level", class: "warlock", label: "Occultiste", min: 5 }, { kind: "feat", key: "pact-of-the-blade", label: "Pacte de la lame" }],
      grants: [],
    };
    const manif = { "pact-of-the-blade": PACTE, "thirsting-blade": SOIF };
    const occultiste: ChoiceSource = {
      key: "warlock-eldritch-invocations",
      label: "Manifestations occultes",
      layer: 5,
      grants: [
        { id: "i1", label: { fr: "Manifestation" }, from: { kind: "feat", category: "eldritch-invocation" } },
        { id: "i2", label: { fr: "Manifestation" }, from: { kind: "feat", category: "eldritch-invocation" } },
      ],
    };
    const faits = { ...facts(10, 10, 5), classLevels: { warlock: 5 } };
    const avec = resolveChoices({ sources: [occultiste], choices: { "warlock-eldritch-invocations.i1": ["pact-of-the-blade"], "warlock-eldritch-invocations.i2": ["thirsting-blade"] }, characterLevel: 5, feats: manif, prerequisiteFacts: faits });
    expect(avec.open.map((c) => c.chosen)).toEqual([["pact-of-the-blade"], ["thirsting-blade"]]);
    const sans = resolveChoices({ sources: [occultiste], choices: { "warlock-eldritch-invocations.i2": ["thirsting-blade"] }, characterLevel: 5, feats: manif, prerequisiteFacts: faits });
    expect(sans.open[1].refused).toEqual([{ value: "thirsting-blade", reasons: ["Prérequis : Pacte de la lame (non pris)"] }]);
  });

  it("sans les faits du personnage, les prérequis ne sont pas jugés mais suivent le don jusqu'à la fiche", () => {
    const r = resolveChoices({ sources: [niveau(4)], choices: { "fighter.l4.feat": ["grappler"] }, characterLevel: 4, feats });
    expect(r.open[0].chosen).toEqual(["grappler"]);
    expect(r.features[0].prerequisites).toEqual(LUTTEUR.prerequisites);
  });

  it("refuse un don pris deux fois, sauf s'il se reprend", () => {
    const sources = [niveau(4), niveau(8)];
    const deuxVigilant = resolveChoices({ sources, choices: { "fighter.l4.feat": ["alert"], "fighter.l8.feat": ["alert"] }, characterLevel: 8, feats });
    expect(deuxVigilant.open.find((c) => c.key === "fighter.l8.feat")!.refused?.[0].reasons).toEqual(["Don déjà pris, il ne se reprend pas"]);
    const deuxDoue = resolveChoices({ sources, choices: { "fighter.l4.feat": ["skilled"], "fighter.l8.feat": ["skilled"] }, characterLevel: 8, feats });
    expect(deuxDoue.open.find((c) => c.key === "fighter.l8.feat")!.chosen).toEqual(["skilled"]);
  });

  it("un don repris doit changer de réponse au choix nommé (Initié à la magie : une autre liste)", () => {
    const sources = [niveau(4), niveau(8)];
    const base = { "fighter.l4.feat": ["magic-initiate"], "fighter.l8.feat": ["magic-initiate"], "fighter.l4.feat.magic-initiate.list": ["cleric"] };
    const meme = resolveChoices({ sources, choices: { ...base, "fighter.l8.feat.magic-initiate.list": ["cleric"] }, characterLevel: 8, feats });
    expect(meme.open.find((c) => c.key === "fighter.l8.feat")!.chosen).toEqual([]);
    const autre = resolveChoices({ sources, choices: { ...base, "fighter.l8.feat.magic-initiate.list": ["wizard"] }, characterLevel: 8, feats });
    expect(autre.open.find((c) => c.key === "fighter.l8.feat")!.chosen).toEqual(["magic-initiate"]);
  });
});

describe("V4-56 — le plafond relevé par une hausse", () => {
  it("une faveur épique porte la caractéristique au-delà de 20, pas une hausse ordinaire", () => {
    const build: CharacterBuild = { species: "", classes: [{ key: "fighter", level: 19 }], abilities: { assigned: { str: 20, dex: 10, con: 10, int: 10, wis: 10, cha: 10 } }, featureKeys: ["a", "b"] };
    const rules = (cap?: number): ResolvedRuleset => ({
      classes: { fighter: { key: "fighter", label: "Guerrier", hitDie: 10, savingThrowProficiencies: [] } },
      features: { a: { key: "a", label: "Hausse", source: "x", modifiers: [{ target: "ability.str", op: "add", value: 1, source: "a", label: "Hausse", layer: 5, ...(cap ? { cap } : {}) }] }, b: { key: "b", label: "rien", source: "x", modifiers: [] } },
      characterRules: { level_cap: 20, ability_score_cap: 20, ability_generation: {}, encumbrance: { capacity_per_strength_lb: 15, tiers: [] }, sell_ratio: 0.5 },
    });
    expect(characterSheet(build, rules(), [], []).abilities.str.score).toBe(20);
    expect(characterSheet(build, rules(30), [], []).abilities.str.score).toBe(21);
  });
});
