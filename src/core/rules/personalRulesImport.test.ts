import { describe, expect, it } from "vitest";
import { appliquerMecanique, disambiguateKeys, duplicateKeys, findConflicts, normalizeEnglishName, referencedRuleKeys, transformPersonalFile } from "./personalRulesImport";

// Données inventées : aucun contenu de règle hors SRD dans le dépôt
// (specs/ruleset-personnel.md §3.4).

describe("transformPersonalFile", () => {
  it("donne à un don la forme SRD (type de don dans source_raw) et ses prérequis", () => {
    const { entries, incomplete, rejected } = transformPersonalFile({
      _lisezmoi: "ignoré",
      Feats: [{ index: "don-invente", name: "Don inventé", name_en: "Made-up Feat", type: "general", prerequisite: "Niveau 4 ou supérieur, Force 13", description: "**Effet.** Une phrase.\nUne autre." }],
    });
    expect(rejected).toEqual([]);
    expect(incomplete).toEqual([]);
    const { entry } = entries[0];
    expect(entry.entry_type).toBe("feature");
    expect(entry.source_raw.type).toBe("general");
    expect(entry.blocks.map((b) => b.block_type)).toEqual(["description", "feat", "prerequisites", "custom_table"]);
    expect(entry.blocks[0].data).toEqual({ segments: [{ text: "**Effet.** Une phrase." }, { text: "Une autre." }] });
    expect(entry.blocks[1].data).toEqual({ category: "general" });
    expect(entry.blocks[2].data).toEqual({
      all: [
        { kind: "level", min: 4 },
        { kind: "ability", any: [{ ability: "str", min: 13 }] },
      ],
    });
  });

  it("V4-56 : écrit la hausse de caractéristique d'un don en brique, jusqu'à 30 pour une faveur épique", () => {
    const { entries } = transformPersonalFile({
      Feats: [
        { index: "don-a", name: "Don A", type: "general", ability_increase: ["for", "dex"], description: "Texte." },
        { index: "faveur-b", name: "Faveur B", type: "epic-boon", repeatable: true, ability_increase: ["for", "dex", "con", "int", "sag", "cha"], description: "Texte." },
      ],
    });
    const choix = (i: number) => entries[i].entry.blocks.find((b) => b.block_type === "choices")?.data;
    expect(choix(0)).toEqual({ grants: [{ id: "ability", label: { fr: "Hausse de caractéristique", en: "Ability Score Increase" }, from: { kind: "ability", options: ["str", "dex"], increase: { amount: 1 } } }] });
    expect(choix(1)).toMatchObject({ grants: [{ from: { kind: "ability", increase: { amount: 1, max: 30 } } }] });
    expect(entries[1].entry.blocks.find((b) => b.block_type === "feat")?.data).toEqual({ category: "epic-boon", repeatable: {} });
  });

  it("donne à un sort les listes de classes et l'école que lit la création de personnage", () => {
    const { entries } = transformPersonalFile({
      Spells: [
        {
          index: "sort-invente",
          name: "Sort inventé",
          name_en: "Made-up Spell",
          level: 2,
          school: "evocation",
          classes: ["bard", "wizard"],
          casting_time: "Action",
          range: "18 m",
          components: ["V", "S", "M"],
          material: "une plume",
          duration: "Instantanée",
          concentration: false,
          ritual: false,
          description: "Texte.",
          higher_level: "Plus fort.",
          source: "Livre 2024",
        },
      ],
    });
    const { entry } = entries[0];
    expect(entry.source_raw.classes).toEqual([{ index: "bard", name: "Bard" }, { index: "wizard", name: "Wizard" }]);
    expect(entry.source_raw.school).toEqual({ index: "evocation", name: "Evocation" });
    expect(entry.source_attribution).toBe("Livre 2024");
    const casting = entry.blocks.find((b) => b.block_type === "spell_casting");
    expect(casting?.data).toMatchObject({ level: 2, school: "Evocation", classes: ["bard", "wizard"], components: ["V", "S", "M"], material: { text: "une plume", consumed: false } });
    // La table brute garde les champs que relit `parseCustomTableFields`.
    const table = entry.blocks.find((b) => b.block_type === "custom_table")?.data as { rows: { field: string; value: string }[] };
    expect(JSON.parse(table.rows.find((r) => r.field === "classes")!.value)).toEqual([{ index: "bard", name: "Bard" }, { index: "wizard", name: "Wizard" }]);
    expect(table.rows.find((r) => r.field === "level")?.value).toBe("2");
  });

  it("importe une entrée sans texte avec son nom et la signale, y compris sous A-completer", () => {
    const { entries, incomplete } = transformPersonalFile({
      "Magic-Items": [{ index: "objet-a", name: "Objet A", type: "Objet merveilleux", rarity: "rare", attunement: "magicien", description: "Texte." }],
      "A-completer": [{ index: "objet-b", name: "Objet B", type: "Arme", rarity: "artefact", description: null, a_completer: "texte à saisir" }],
    });
    expect(entries.map((e) => e.entry.entry_key)).toEqual(["objet-a", "objet-b"]);
    expect(entries[0].entry.blocks.find((b) => b.block_type === "item_properties")?.data).toEqual({
      rarity: "rare",
      requires_attunement: true,
      attunement_restriction: "magicien",
      category: "Objet merveilleux",
    });
    expect(incomplete).toEqual([{ family: "Magic-Items", entryKey: "objet-b", name: "Objet B", reason: "texte à saisir" }]);
  });

  it("rattache une sous-classe à sa classe et garde ses sorts toujours préparés", () => {
    const { entries, incomplete } = transformPersonalFile({
      Subclasses: [
        {
          index: "voie-inventee",
          name: "Voie inventée",
          class: { index: "fighter", name: "Guerrier" },
          summary: "Accroche",
          description: "Intro.",
          features: [
            { name: "Première", level: 3, description: "Texte 3.", spells: [{ key: "shield", name: "Bouclier", at_level: 3, always_prepared: true }, { key: null, name: "Inconnu", at_level: 5 }] },
            { name: "Deuxième", level: 7, description: "Texte 7." },
          ],
          spellcasting: { ability: "int", caster_weight: { fraction: "third", rounding: "down" }, spell_list: "wizard", slots: [{ level: 3, counts: [2], cantrips: 2, prepared: 3 }] },
        },
      ],
    });
    // V4-57 (ADR 0155) : la sous-classe cite ses aptitudes, qui deviennent des fiches `feature` à part.
    expect(entries.map((e) => [e.entry.entry_type, e.entry.entry_key])).toEqual([
      ["subclass", "voie-inventee"],
      ["feature", "voie-inventee-premiere"],
      ["feature", "voie-inventee-deuxieme"],
    ]);
    const { entry } = entries[0];
    expect(entry.source_raw.class).toEqual({ index: "fighter", name: "Fighter" });
    expect(entry.blocks.map((b) => b.block_type)).toEqual(["description", "subclass_features", "subclass_spellcasting", "custom_table"]);
    expect(entry.blocks[1].data).toEqual({
      features: [
        { feature: "voie-inventee-premiere", level: 3 },
        { feature: "voie-inventee-deuxieme", level: 7 },
      ],
    });
    const premiere = entries[1].entry;
    expect(premiere.name).toBe("Première");
    expect(premiere.source_raw).toMatchObject({ class: { index: "fighter" }, subclass: { index: "voie-inventee" }, level: 3 });
    expect(premiere.blocks.map((b) => b.block_type)).toEqual(["description", "granted_spells", "custom_table"]);
    expect(premiere.blocks[1].data).toEqual({ spells: [{ key: "shield", at_level: 3, always_prepared: true }] });
    expect(entries[2].entry.blocks.map((b) => b.block_type)).toEqual(["description", "custom_table"]);
    expect(referencedRuleKeys(entries.map((e) => e.entry))).toEqual(["shield"]);
    expect(incomplete[0].reason).toContain("Inconnu");
  });

  it("fait un stat_block d'un profil fixe, et laisse en texte un profil qui dépend du sort", () => {
    const { entries } = transformPersonalFile({
      Monsters: [
        { index: "bestiole", name: "Bestiole", type: "Aberration", size: "P", ac: "12", hp: "7 (2d6)", cr: "1/8 (25 PX)", speed: "9 m", abilities: { for: 6, dex: 15, con: 10, int: 14, sag: 14, cha: 11 }, actions: ["Morsure : 1d4 perforants."], bonus_actions: ["Bond. Se déplace."] },
        { index: "esprit-x", name: "Esprit X", ac: "11 + niveau du sort", hp: "20 + 5 par niveau", cr: "aucun", abilities: { for: 10, dex: 10, con: 10, int: 10, sag: 10, cha: 10 }, actions: ["Coup : 1d8."] },
      ],
    });
    const fixed = entries[0].entry.blocks.find((b) => b.block_type === "stat_block")?.data as { armor_class: number; hit_points: number; challenge_rating: number; abilities: { wis: number } };
    expect(fixed).toMatchObject({ armor_class: 12, hit_points: 7, challenge_rating: 0.125, abilities: { wis: 14 } });
    expect(entries[0].entry.blocks.find((b) => b.block_type === "actions")?.data).toEqual({
      actions: [
        { name: "Morsure", description: "1d4 perforants." },
        { name: "Bond (action Bonus)", description: "Se déplace." },
      ],
    });
    expect(entries[1].entry.blocks.some((b) => b.block_type === "stat_block")).toBe(false);
  });

  it("rejette une entrée illisible seule, sans perdre les autres", () => {
    const { entries, rejected } = transformPersonalFile({
      Spells: [
        { index: "Mauvaise Clé", name: "X", level: 1 },
        { index: "bon-sort", name: "Bon", level: 1, school: "illusion", classes: [], components: [] },
      ],
    });
    expect(entries.map((e) => e.entry.entry_key)).toEqual(["bon-sort"]);
    expect(rejected).toHaveLength(1);
  });

  it("donne à un historique la forme SRD que lit la création de personnage, et son bloc dédié", () => {
    const { entries, incomplete, rejected } = transformPersonalFile({
      Backgrounds: [
        {
          index: "histo-invente",
          name: "Historique inventé",
          name_en: "Made-up Background",
          ability_scores: ["str", "dex", "wis"],
          feat: { index: "magic-initiate", name: "Initié", note: "Druid" },
          skills: ["sleight-of-hand", "perception"],
          tool: { index: "tool-navigators-tools", name: "Instruments" },
          equipment: [
            { label: "A", items: [{ label: "Dague", quantity: 2, key: "dagger" }, { label: "Bibelot", quantity: 1 }], gold: 12 },
            { label: "B", items: [], gold: 50 },
          ],
          presets: { "magic-initiate.list": ["druid"] },
          description: "Une enfance inventée.",
        },
      ],
    });
    expect(rejected).toEqual([]);
    expect(incomplete).toEqual([]);
    const { entry } = entries[0];
    expect(entry.entry_type).toBe("background");
    // Les champs que relisent mapBackgroundModifiers, extractBackgroundFeat, extractBackgroundAbilityScores, mapProficiencies.
    expect(entry.source_raw.ability_scores).toEqual([{ index: "str", name: "STR" }, { index: "dex", name: "DEX" }, { index: "wis", name: "WIS" }]);
    expect(entry.source_raw.feat).toEqual({ index: "magic-initiate", name: "Initié", note: "Druid" });
    expect(entry.source_raw.proficiencies).toEqual([
      { index: "skill-sleight-of-hand", name: "Skill: sleight-of-hand" },
      { index: "skill-perception", name: "Skill: perception" },
      { index: "tool-navigators-tools", name: "Instruments" },
    ]);
    const bg = entry.blocks.find((b) => b.block_type === "background");
    expect(bg?.data).toEqual({
      ability_scores: ["str", "dex", "wis"],
      feat: { kind: "rule", key: "magic-initiate" },
      skill_proficiencies: ["sleight_of_hand", "perception"],
      tool_proficiency: "Instruments",
      equipment_options: [
        { label: "A", items: [{ ref: { kind: "rule", key: "dagger" }, label: "Dague", quantity: 2 }, { label: "Bibelot", quantity: 1 }], gold: { value: 12, unit: "gp" } },
        { label: "B", items: [], gold: { value: 50, unit: "gp" } },
      ],
    });
    // La liste imposée au don, comme l'Acolyte du SRD (data/srd/choices-2024.json).
    expect(entry.blocks.find((b) => b.block_type === "choices")?.data).toEqual({ grants: [], presets: { "magic-initiate.list": ["druid"] } });
    expect(referencedRuleKeys([entry])).toEqual(["magic-initiate", "dagger"]);
  });

  it("garde un outil au choix comme choix de maîtrise, pas comme maîtrise fixe", () => {
    const { entries } = transformPersonalFile({
      Backgrounds: [
        { index: "histo-b", name: "B", ability_scores: ["str", "int", "wis"], feat: { index: "alert" }, skills: ["athletics", "perception"], tool_choice: "Un type de boîte de jeux", equipment: [{ label: "B", items: [], gold: 50 }], description: "Texte." },
      ],
    });
    const { entry } = entries[0];
    expect(entry.source_raw.proficiencies).toEqual([
      { index: "skill-athletics", name: "Skill: athletics" },
      { index: "skill-perception", name: "Skill: perception" },
    ]);
    expect(entry.source_raw.proficiency_choices).toEqual([{ desc: "Un type de boîte de jeux", choose: 1, type: "proficiencies" }]);
    expect((entry.blocks.find((b) => b.block_type === "background")?.data as { tool_proficiency?: string }).tool_proficiency).toBe("Un type de boîte de jeux");
  });

  it("rejette un historique sans ses trois caractéristiques ou sans don", () => {
    const { entries, rejected } = transformPersonalFile({
      Backgrounds: [
        { index: "sans-don", name: "Sans don", ability_scores: ["str", "dex", "wis"], skills: [] },
        { index: "deux-carac", name: "Deux", ability_scores: ["str", "dex"], feat: { index: "alert" }, skills: [] },
      ],
    });
    expect(entries).toEqual([]);
    expect(rejected.map((r) => r.entryKey)).toEqual(["sans-don", "deux-carac"]);
  });

  it("une fiche de lignage nomme son espèce, sans vitesse à elle ; une espèce sans vitesse ni espèce parente est refusée (V4-58)", () => {
    const { entries, rejected } = transformPersonalFile({
      Species: [
        { index: "lignage-invente", name: "Lignage inventé", lineage_of: "aasimar", traits: ["lignage-invente-aura"] },
        { index: "sans-vitesse", name: "Sans vitesse", traits: ["darkvision-60"] },
      ],
    });
    expect(rejected.map((r) => r.entryKey)).toEqual(["sans-vitesse"]);
    const lignage = entries[0].entry;
    expect(lignage.source_raw.species).toEqual({ index: "aasimar" });
    expect(lignage.blocks.find((b) => b.block_type === "species_traits")?.data).toEqual({
      lineage_of: { kind: "rule", key: "aasimar" },
      traits: [{ kind: "rule", key: "lignage-invente-aura" }],
    });
  });

  it("fait d'une espèce une fiche à traits référencés, et de chaque trait une aptitude rattachée", () => {
    const { entries, rejected } = transformPersonalFile({
      Species: [
        {
          index: "espece-inventee",
          name: "Espèce inventée",
          type: "Humanoid",
          size: "Medium",
          sizes: [{ label: "Moyenne", range: "1 à 2 m" }, { label: "Petite" }],
          speed: 30,
          lifespan: "200 ans",
          traits: ["espece-inventee-ailes", "darkvision-60"],
          description: "Un peuple inventé.",
        },
      ],
      Traits: [{ index: "espece-inventee-ailes", name: "Ailes", species: ["espece-inventee"], description: "Vous volez." }],
    });
    expect(rejected).toEqual([]);
    const species = entries.find((e) => e.family === "Species")!.entry;
    expect(species.entry_type).toBe("species");
    // `speed` nombre et `traits` en {index} : ce que lisent mapSpeciesModifiers et la fiche jouable.
    expect(species.source_raw.speed).toBe(30);
    expect(species.source_raw.traits).toEqual([{ index: "espece-inventee-ailes" }, { index: "darkvision-60" }]);
    expect(species.blocks.find((b) => b.block_type === "species_traits")?.data).toEqual({
      creature_type: "humanoid",
      sizes: [{ label: "Moyenne", range: "1 à 2 m" }, { label: "Petite" }],
      speed: { value: 30, unit: "ft" },
      lifespan: "200 ans",
      traits: [{ kind: "rule", key: "espece-inventee-ailes" }, { kind: "rule", key: "darkvision-60" }],
    });
    const trait = entries.find((e) => e.family === "Traits")!.entry;
    expect(trait.entry_type).toBe("feature");
    expect(trait.source_raw.species).toEqual([{ index: "espece-inventee" }]);
    // Un trait n'a pas de `type` de don : il n'entre pas au catalogue des dons.
    expect(trait.source_raw.type).toBeUndefined();
    expect(referencedRuleKeys([species, trait])).toEqual(["espece-inventee-ailes", "darkvision-60"]);
  });
});

describe("findConflicts", () => {
  const { entries } = transformPersonalFile({
    Spells: [
      { index: "rire-invente", name: "Rire inventé", name_en: "Tasha's Hideous Laughter", level: 1, school: "enchantment", classes: [], components: [] },
      { index: "fireball", name: "Boule", name_en: "Ball", level: 3, school: "evocation", classes: [], components: [] },
      { index: "sort-maison", name: "Maison", name_en: "Home", level: 1, school: "evocation", classes: [], components: [] },
      { index: "sort-neuf", name: "Neuf", name_en: "New", level: 1, school: "evocation", classes: [], components: [] },
    ],
  });
  const plain = entries.map((e) => e.entry);
  const official = [
    { key: "hideous-laughter", entryType: "spell", name: "Hideous Laughter" },
    { key: "fireball", entryType: "spell", name: "Fireball" },
  ];

  it("refuse un homonyme du SRD, une clé officielle et une fiche maison existante", () => {
    expect(findConflicts(plain, official, new Set(["sort-maison"]))).toEqual([
      { entryKey: "rire-invente", name: "Rire inventé", reason: "official_name", existingKey: "hideous-laughter" },
      { entryKey: "fireball", name: "Boule", reason: "official_key", existingKey: "fireball" },
      { entryKey: "sort-maison", name: "Maison", reason: "homebrew_key", existingKey: "sort-maison" },
    ]);
  });

  it("laisse passer une fiche maison que l'auteur accepte de remplacer", () => {
    expect(findConflicts(plain, official, new Set(["sort-maison"]), new Set(["sort-maison"])).map((c) => c.entryKey)).toEqual(["rire-invente", "fireball"]);
  });

  it("repère une clé en double dans le lot", () => {
    expect(duplicateKeys([...plain, plain[3]])).toEqual(["sort-neuf"]);
  });

  it("ignore le possessif d'un auteur dans le nom d'un sort, pas d'un objet", () => {
    expect(normalizeEnglishName("Evard's Black Tentacles", "spell")).toBe("black tentacles");
    expect(normalizeEnglishName("Black Tentacles", "spell")).toBe("black tentacles");
    expect(normalizeEnglishName("Mariner's Armor", "magic_item")).toBe("mariner s armor");
  });

  it("ne compare un don qu'aux dons officiels, pas aux traits d'espèce", () => {
    const { entries: feats } = transformPersonalFile({ Feats: [{ index: "chanceux-x", name: "Chanceux", name_en: "Lucky", type: "origin", description: "x" }] });
    const trait = { key: "lucky", entryType: "feature", name: "Lucky", rawType: null };
    expect(findConflicts([feats[0].entry], [trait], new Set())).toEqual([]);
    expect(findConflicts([feats[0].entry], [{ ...trait, rawType: "origin" }], new Set())).toHaveLength(1);
  });

  it("suffixe une clé déjà prise par une fiche officielle d'un autre type", () => {
    const { entries: subs } = transformPersonalFile({ Subclasses: [{ index: "assassin", name: "Assassin", class: { index: "rogue" }, features: [{ name: "A", level: 3, description: "x" }] }] });
    const list = [subs[0].entry];
    expect(disambiguateKeys(list, [{ key: "assassin", entryType: "monster", name: "Assassin" }])).toEqual([{ from: "assassin", to: "assassin-subclass" }]);
    expect(list[0].entry_key).toBe("assassin-subclass");
  });

  it("V4-197 : une sous-classe suffixée emmène ses aptitudes et les renvois de sa progression", () => {
    const { entries } = transformPersonalFile({ Subclasses: [{ index: "assassin", name: "Assassin", class: { index: "rogue" }, features: [{ name: "Coup", level: 3, description: "x" }] }] });
    const list = entries.map((e) => e.entry);
    expect(disambiguateKeys(list, [{ key: "assassin", entryType: "monster", name: "Assassin" }])).toEqual([
      { from: "assassin", to: "assassin-subclass" },
      { from: "assassin-coup", to: "assassin-subclass-coup" },
    ]);
    expect(list.map((e) => e.entry_key)).toEqual(["assassin-subclass", "assassin-subclass-coup"]);
    expect(list[0].blocks.find((b) => b.block_type === "subclass_features")?.data).toEqual({ features: [{ feature: "assassin-subclass-coup", level: 3 }] });
    expect(list[1].source_raw.subclass).toEqual({ index: "assassin-subclass", name: "Assassin" });
  });
});

describe("V4-247 — appliquerMecanique sur un sort", () => {
  const sort = () =>
    transformPersonalFile({
      Spells: [{ index: "sort-invente", name: "Sort inventé", level: 0, school: "evocation", classes: ["wizard"], casting_time: "Action", range: "Personnelle", components: ["V"], duration: "Instantanée", description: "Une émanation." }],
    }).entries.map((e) => e.entry);

  it("pose ses effets, sa montée en puissance par paliers et sa zone dans l'incantation", () => {
    const entries = sort();
    const effects = {
      targets: { kind: "creature" },
      effects: [{ action: "saving_throw", who: "target", ability: "con", dc: { op: "ref", name: "spell_save_dc" }, on_fail: [{ action: "deal_damage", who: "target", amount: { op: "dice", count: 1, faces: 6 }, damage_type: "radiant" }] }],
      durable_effects: [],
      variants: null,
    };
    const { inconnues } = appliquerMecanique(entries, {
      "sort-invente": { effects, scaling: { axis: "character_level", table: { "1": "1d6", "5": "2d6" } }, area: { shape: "emanation", size: 1.5, origin: "self", chosen: true } },
    });
    expect(inconnues).toEqual([]);
    const fiche = entries[0]!;
    expect(fiche.blocks.map((b) => [b.block_type, b.display_order])).toEqual([
      ["description", 100],
      ["spell_casting", 200],
      ["effects", 300],
      ["scaling", 400],
      ["custom_table", 900],
    ]);
    expect(fiche.blocks.find((b) => b.block_type === "scaling")?.data).toEqual({ axis: "character_level", base: 1, rule: null, table: { "1": "1d6", "5": "2d6" } });
    expect((fiche.blocks.find((b) => b.block_type === "spell_casting")?.data as { area?: unknown }).area).toEqual({ shape: "emanation", size: 1.5, origin: "self", chosen: true });
  });

  it("refuse une zone sur une fiche sans incantation, et une table de montée illisible", () => {
    const aptitude = transformPersonalFile({
      Subclasses: [{ index: "voie-inventee", name: "Voie inventée", class: { index: "rogue" }, features: [{ name: "Coup inventé", level: 3, description: "Une phrase." }] }],
    }).entries.map((e) => e.entry);
    expect(() => appliquerMecanique(aptitude, { "voie-inventee-coup-invente": { area: { shape: "sphere", size: 6, origin: "point" } } })).toThrow(/voie-inventee-coup-invente/);
    expect(() => appliquerMecanique(sort(), { "sort-invente": { scaling: { table: { "1": 3 } } } })).toThrow(/sort-invente/);
  });
});

describe("V4-197 — appliquerMecanique", () => {
  const sousClasse = () =>
    transformPersonalFile({
      Subclasses: [{ index: "voie-inventee", name: "Voie inventée", class: { index: "rogue" }, features: [{ name: "Coup inventé", level: 3, description: "Une phrase." }] }],
    }).entries.map((e) => e.entry);

  it("pose les briques saisies à part sur l'aptitude, dans l'ordre et sous les libellés de l'import du SRD", () => {
    const entries = sousClasse();
    const { inconnues } = appliquerMecanique(entries, {
      _lisezmoi: "ignoré",
      "voie-inventee-coup-invente": {
        _regle: "commentaire",
        modifiers: [{ target: "initiative", op: "advantage" }],
        resources: { resources: [{ key: "des-inventes", label: { fr: "Dés inventés" }, max: { op: "num", value: 2 }, recharge: "long_rest" }] },
        coverage: { gaps: [] },
      },
    });
    expect(inconnues).toEqual([]);
    const aptitude = entries.find((e) => e.entry_key === "voie-inventee-coup-invente")!;
    expect(aptitude.blocks.map((b) => [b.block_type, b.display.label, b.display_order])).toEqual([
      ["description", "Description", 100],
      ["modifiers", "Modificateurs", 190],
      ["resources", "Ressources", 210],
      ["coverage", "Couverture", 230],
      ["custom_table", "Données brutes", 900],
    ]);
  });

  it("refuse une brique mal écrite et nomme une clé sans fiche", () => {
    const entries = sousClasse();
    expect(() => appliquerMecanique(entries, { "voie-inventee-coup-invente": { modifiers: [{ target: 3 }] } })).toThrow(/voie-inventee-coup-invente/);
    expect(appliquerMecanique(entries, { "fiche-absente": { modifiers: [] } }).inconnues).toEqual(["fiche-absente"]);
  });

  it("remplace une brique de même type plutôt que de la doubler", () => {
    const entries = sousClasse();
    appliquerMecanique(entries, { "voie-inventee-coup-invente": { modifiers: [{ target: "initiative", op: "advantage" }] } });
    appliquerMecanique(entries, { "voie-inventee-coup-invente": { modifiers: [{ target: "speed", op: "add", value: 3 }] } });
    const blocs = entries.find((e) => e.entry_key === "voie-inventee-coup-invente")!.blocks.filter((b) => b.block_type === "modifiers");
    expect(blocs).toHaveLength(1);
  });

  it("fusionne les colonnes propres d'une sous-classe dans son bloc d'aptitudes, renvois gardés ; une colonne inconnue est refusée", () => {
    const entries = sousClasse();
    appliquerMecanique(entries, {
      "voie-inventee": {
        subclass_columns: {
          columns: [{ key: "des_inventes", label: { fr: "Dés" }, kind: "value" }],
          rows: [{ level: 3, values: { des_inventes: 4 } }],
        },
      },
    });
    expect(entries.find((e) => e.entry_key === "voie-inventee")!.blocks.find((b) => b.block_type === "subclass_features")?.data).toEqual({
      features: [{ feature: "voie-inventee-coup-invente", level: 3 }],
      columns: [{ key: "des_inventes", label: { fr: "Dés" }, kind: "value" }],
      rows: [{ level: 3, values: { des_inventes: 4 } }],
    });
    expect(() => appliquerMecanique(sousClasse(), { "voie-inventee": { subclass_columns: { columns: [], rows: [{ level: 3, values: { autre: 1 } }] } } })).toThrow(/voie-inventee/);
  });

  it("reprend en entier les sorts accordés d'une aptitude (lancer gratuit, caractéristique) ; une caractéristique inconnue est refusée", () => {
    const entries = sousClasse();
    const sorts = { spells: [{ key: "sort-invente", at_level: 18, always_prepared: true, ability: "int", free_cast: { uses: 1, refresh: "long_rest" } }] };
    appliquerMecanique(entries, { "voie-inventee-coup-invente": { granted_spells: sorts } });
    const blocs = entries.find((e) => e.entry_key === "voie-inventee-coup-invente")!.blocks.filter((b) => b.block_type === "granted_spells");
    expect(blocs.map((b) => [b.data, b.display_order])).toEqual([[sorts, 140]]);
    expect(() => appliquerMecanique(sousClasse(), { "voie-inventee-coup-invente": { granted_spells: { spells: [{ key: "x", ability: "luck" }] } } })).toThrow(/voie-inventee-coup-invente/);
  });

  it("donne à une créature son profil entier et ses actions chiffrées, que son texte ne donne pas", () => {
    const entries = transformPersonalFile({ Monsters: [{ index: "bete-inventee", name: "Bête inventée", type: "Bête", size: "M", ac: "12 + votre Sagesse", hp: "5 par niveau", cr: "aucun", abilities: { for: 14, dex: 14, con: 15, int: 8, sag: 14, cha: 11 }, actions: ["Coup : au contact."] }] }).entries.map((e) => e.entry);
    const profil = { size: "M", creature_type: "Bête", armor_class: 12, hit_points: 5, hit_dice: "1d8", speed: {}, abilities: { str: 14, dex: 14, con: 15, int: 8, wis: 14, cha: 11 }, challenge_rating: 0, proficiency_bonus: 2, profile_formulas: { base_level: 0, armor_class: { op: "add", args: [{ op: "num", value: 12 }, { op: "ref", name: "ability.wis" }] } } };
    const actions = [{ name: "Coup", description: "Corps à corps.", damage: [{ dice: { op: "num", value: 3 }, type: "slashing" }] }];
    appliquerMecanique(entries, { "bete-inventee": { stat_block: profil, creature_actions: actions } });
    const bete = entries.find((e) => e.entry_key === "bete-inventee")!;
    expect(bete.blocks.find((b) => b.block_type === "stat_block")?.data).toMatchObject({ profile_formulas: { base_level: 0 } });
    expect(bete.blocks.filter((b) => b.block_type === "actions").map((b) => b.data)).toEqual([{ actions }]);
    expect(() => appliquerMecanique(entries, { "bete-inventee": { stat_block: { size: "M" } } })).toThrow(/bete-inventee/);
  });
});
