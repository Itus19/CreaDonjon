import { describe, expect, it } from "vitest";
import {
  belongsToAnotherSubclass,
  grantedFeatureSpells,
  mergeProgressions,
  subclassChoiceKey,
  subclassFeatureEntryKey,
  subclassFeatureRefsUpTo,
  subclassFeatureSlug,
  subclassFeaturesV1ToV2,
  subclassProgression,
} from "./subclass";
import { resolveChoices, type ChoiceSource } from "./choices";
import { characterSheet, type CharacterBuild, type ResolvedRuleset } from "./sheet";
import { parseBlockData, zSubclassFeaturesBlockData, type SubclassFeaturesBlockData } from "../schemas/rule-blocks/blocks";
import type { ChoiceGrant } from "../schemas/rule-blocks/choices";

/** Domaine de la Vie (SRD 5.2.1), réduit aux renvois. */
const LIFE: SubclassFeaturesBlockData = {
  features: [
    { feature: "life-disciple-of-life", level: 3 },
    { feature: "life-domain-spells", level: 3 },
    { feature: "life-preserve-life", level: 3 },
    { feature: "life-blessed-healer", level: 6 },
    { feature: "life-supreme-healing", level: 17 },
  ],
};

/** Une sous-classe à colonne propre (forme seulement : des dés de supériorité). */
const DES: SubclassFeaturesBlockData = {
  features: [{ feature: "exemple-des", level: 3 }],
  columns: [
    { key: "superiority_dice", label: { fr: "Dés de supériorité" }, kind: "value" },
    { key: "superiority_die", label: { fr: "Dé" }, kind: "die" },
  ],
  rows: [
    { level: 3, values: { superiority_dice: 4, superiority_die: 8 } },
    { level: 7, values: { superiority_dice: 5 } },
    { level: 10, values: { superiority_die: 10 } },
  ],
};

describe("V4-57 — le bloc subclass_features cite des fiches d'aptitude", () => {
  it("accepte des renvois, refuse une ligne qui cite une colonne inconnue", () => {
    expect(zSubclassFeaturesBlockData.safeParse(LIFE).success).toBe(true);
    expect(zSubclassFeaturesBlockData.safeParse(DES).success).toBe(true);
    const faux = { ...DES, rows: [{ level: 3, values: { inconnue: 1 } }] };
    expect(zSubclassFeaturesBlockData.safeParse(faux).success).toBe(false);
    expect(zSubclassFeaturesBlockData.safeParse({ features: [] }).success).toBe(false);
  });

  it("une aptitude n'arrive qu'à son niveau de classe", () => {
    expect(subclassFeatureRefsUpTo(LIFE, 2)).toEqual([]);
    expect(subclassFeatureRefsUpTo(LIFE, 6).map((r) => r.feature)).toEqual([
      "life-disciple-of-life",
      "life-domain-spells",
      "life-preserve-life",
      "life-blessed-healer",
    ]);
    expect(subclassFeatureRefsUpTo(undefined, 20)).toEqual([]);
  });

  it("la colonne propre se fusionne dans la progression de la classe, sans écraser celle-ci", () => {
    const sc = subclassProgression(DES);
    expect(sc).toEqual({ 3: { superiority_dice: 4, superiority_die: 8 }, 7: { superiority_dice: 5 }, 10: { superiority_die: 10 } });
    const classe = { 1: { second_wind: 2 }, 4: { second_wind: 3 } };
    expect(mergeProgressions(classe, sc)).toEqual({
      1: { second_wind: 2 },
      3: { superiority_dice: 4, superiority_die: 8 },
      4: { second_wind: 3 },
      7: { superiority_dice: 5 },
      10: { superiority_die: 10 },
    });
    expect(mergeProgressions(classe, {})).toBe(classe);
    expect(mergeProgressions({ 3: { x: 1 } }, { 3: { x: 9, y: 2 } })).toEqual({ 3: { x: 1, y: 2 } });
  });
});

describe("V4-57 — relire la forme 1 (aptitudes en ligne)", () => {
  const brut = new Map<string, unknown>([["custom_table", { rows: [{ field: "index", value: "champion" }, { field: "name", value: "Champion" }] }]]);

  it("chaque aptitude devient un renvoi vers <sous-classe>-<identifiant>", () => {
    const v1 = { features: [{ name: "Improved Critical", level: 3, description: "…", modifiers: [] }, { name: "Survivor", level: 18, description: "…" }] };
    expect(subclassFeaturesV1ToV2(v1, brut)).toEqual({
      features: [
        { feature: "champion-improved-critical", level: 3 },
        { feature: "champion-survivor", level: 18 },
      ],
    });
  });

  it("une donnée déjà en forme 2 passe telle quelle (l'import n'écrit pas la version)", () => {
    expect(subclassFeaturesV1ToV2(LIFE, new Map())).toBe(LIFE);
    expect(parseBlockData("subclass_features", LIFE, 1)).toEqual({ ok: true, blockType: "subclass_features", data: LIFE });
  });

  it("sans clé de sous-classe, refus nommé plutôt qu'une clé inventée", () => {
    const r = parseBlockData("subclass_features", { features: [{ name: "Survivor", level: 18, description: "…" }] }, 1);
    expect(r.ok).toBe(false);
  });
});

describe("V4-57 — les sorts accordés d'office (bloc granted_spells)", () => {
  it("niveau de CLASSE quand une classe accorde la fiche, de personnage sinon", () => {
    const spells = grantedFeatureSpells(
      [
        { key: "bless", at_level: 3, always_prepared: true },
        { key: "revivify", at_level: 5, always_prepared: true },
      ],
      "cleric"
    );
    expect(spells).toEqual([
      { key: "bless", atLevel: 3, classKey: "cleric", alwaysPrepared: true },
      { key: "revivify", atLevel: 5, classKey: "cleric", alwaysPrepared: true },
    ]);
    expect(grantedFeatureSpells([{ key: "misty-step", free_cast: { uses: 1, refresh: "long_rest" } }], undefined)).toEqual([
      { key: "misty-step", atLevel: 1, alwaysPrepared: false, freeCast: { uses: 1, refresh: "long_rest" } },
    ]);
  });

  it("un clerc 5 / guerrier 3 n'a que les sorts de son niveau de CLERC", () => {
    const feature = { key: "life-domain-spells", label: "Sorts du Domaine de la Vie", source: "class:cleric", modifiers: [], spells: grantedFeatureSpells(
      [
        { key: "bless", at_level: 3, always_prepared: true },
        { key: "revivify", at_level: 5, always_prepared: true },
        { key: "death-ward", at_level: 7, always_prepared: true },
      ],
      "cleric"
    ) };
    const ruleset: ResolvedRuleset = {
      classes: {
        cleric: { key: "cleric", label: "Clerc", hitDie: 8, savingThrowProficiencies: [] },
        fighter: { key: "fighter", label: "Guerrier", hitDie: 10, savingThrowProficiencies: [] },
      },
      features: { [feature.key]: feature },
    };
    const build: CharacterBuild = {
      species: "human",
      classes: [
        { key: "cleric", level: 5 },
        { key: "fighter", level: 3 },
      ],
      abilities: { assigned: { str: 10, dex: 10, con: 10, int: 10, wis: 16, cha: 10 } },
      featureKeys: [feature.key],
    };
    expect(characterSheet(build, ruleset, [], []).grantedSpells.map((s) => s.key)).toEqual(["bless", "revivify"]);
  });
});

describe("V4-57 — les choix d'une aptitude de sous-classe gardent leur clé stockée", () => {
  const AFFINITE: ChoiceGrant[] = [{ id: "damage-type", label: { fr: "Type de dégâts" }, from: { kind: "damage_type", options: ["acid", "cold", "fire", "lightning", "poison"] } }];

  it("<sous-classe>.<identifiant du nom de base>, comme avant V4-57", () => {
    expect(subclassChoiceKey("draconic-sorcery", "Elemental Affinity")).toBe("draconic-sorcery.elemental-affinity");
    expect(subclassChoiceKey("hunter", "Hunter's Prey")).toBe("hunter.hunter-s-prey");
    expect(subclassChoiceKey("college-de-la-seduction", "Magie envoûtante")).toBe("college-de-la-seduction.magie-envoutante");
  });

  it("un choix stocké sous l'ancienne clé est retrouvé", () => {
    const source: ChoiceSource = {
      key: subclassChoiceKey("draconic-sorcery", "Elemental Affinity"),
      label: "Affinité élémentaire",
      layer: 3,
      grants: AFFINITE,
      classKey: "sorcerer",
      origin: "class",
    };
    const r = resolveChoices({
      sources: [source],
      choices: { "draconic-sorcery.elemental-affinity.damage-type": ["fire"] },
      characterLevel: 6,
      classLevels: { sorcerer: 6 },
    });
    expect(r.open).toEqual([expect.objectContaining({ key: "draconic-sorcery.elemental-affinity.damage-type", chosen: ["fire"] })]);
  });
});

describe("le choix de sort élargi (Découvertes magiques, Savant en évocation)", () => {
  const SPELLS = {
    "cure-wounds": { level: 1, lists: ["cleric", "druid"], school: "abjuration" },
    fireball: { level: 3, lists: ["wizard"], school: "evocation" },
    "magic-missile": { level: 1, lists: ["wizard"], school: "evocation" },
    shield: { level: 1, lists: ["wizard"], school: "abjuration" },
    "eldritch-blast": { level: 0, lists: ["warlock"], school: "evocation" },
  };

  it("plusieurs listes : un sort de l'une d'elles est retenu", () => {
    const r = resolveChoices({
      sources: [{ key: "lore", label: "Collège du savoir", layer: 3, grants: [{ id: "discoveries", label: { fr: "Découvertes" }, count: 2, from: { kind: "spell", lists: ["cleric", "druid", "wizard"], always_prepared: true } }] }],
      choices: { "lore.discoveries": ["cure-wounds", "eldritch-blast"] },
      characterLevel: 6,
      spells: SPELLS,
    });
    expect(r.open[0].chosen).toEqual(["cure-wounds"]);
  });

  it("école et niveau maximal : deux sorts d'évocation de niveau 2 au plus", () => {
    const r = resolveChoices({
      sources: [{ key: "evoker", label: "Évocateur", layer: 3, grants: [{ id: "savant", label: { fr: "Savant" }, count: 2, from: { kind: "spell", list: "wizard", max_level: 2, school: "evocation" } }] }],
      choices: { "evoker.savant": ["fireball", "shield", "magic-missile"] },
      characterLevel: 3,
      spells: SPELLS,
    });
    expect(r.open[0].chosen).toEqual(["magic-missile"]);
  });
});

describe("V3.1-202 — la clé d'une aptitude de sous-classe", () => {
  it("un nom anglais du SRD garde sa clé d'avant (choix stockés et fiches à briques inchangés)", () => {
    expect(subclassFeatureSlug("Hunter's Prey")).toBe("hunter-s-prey");
    expect(subclassFeatureSlug("Improved Critical")).toBe("improved-critical");
    expect(subclassFeatureSlug("Elemental Affinity")).toBe("elemental-affinity");
  });

  it("un nom français garde ses lettres accentuées, sans accent (« envoûtante » ne se coupe plus en deux)", () => {
    expect(subclassFeatureSlug("Magie envoûtante")).toBe("magie-envoutante");
    expect(subclassFeatureSlug("Mante de majesté")).toBe("mante-de-majeste");
    expect(subclassFeatureSlug("Majesté souveraine")).toBe("majeste-souveraine");
  });
});

describe("V3.1-202 — la fiche à briques d'une aptitude", () => {
  it("sa clé : celle de la sous-classe, un tiret, celle de l'aptitude", () => {
    expect(subclassFeatureEntryKey("college-de-la-seduction", "Magie envoûtante")).toBe("college-de-la-seduction-magie-envoutante");
    expect(subclassFeatureEntryKey("champion", "Improved Critical")).toBe("champion-improved-critical");
  });
});

describe("V3.1-199 — une aptitude de la progression de classe qui appartient à une sous-classe", () => {
  const lore = { subclass: { index: "college-of-lore" }, class: { index: "bard" } };

  it("est écartée si la sous-classe choisie est une autre, ou si aucune n'est choisie", () => {
    expect(belongsToAnotherSubclass(lore, "college-de-la-seduction")).toBe(true);
    expect(belongsToAnotherSubclass(lore, undefined)).toBe(true);
  });

  it("reste pour la sous-classe qu'elle désigne, et une aptitude de classe ordinaire reste toujours", () => {
    expect(belongsToAnotherSubclass(lore, "college-of-lore")).toBe(false);
    expect(belongsToAnotherSubclass({ class: { index: "bard" } }, "college-de-la-seduction")).toBe(false);
    expect(belongsToAnotherSubclass(null, undefined)).toBe(false);
  });
});
