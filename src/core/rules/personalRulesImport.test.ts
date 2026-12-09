import { describe, expect, it } from "vitest";
import { disambiguateKeys, duplicateKeys, findConflicts, normalizeEnglishName, referencedSpellKeys, transformPersonalFile } from "./personalRulesImport";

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
    expect(entry.blocks.map((b) => b.block_type)).toEqual(["description", "prerequisites", "custom_table"]);
    expect(entry.blocks[0].data).toEqual({ segments: [{ text: "**Effet.** Une phrase." }, { text: "Une autre." }] });
    expect(entry.blocks[1].data).toEqual({ items: ["Niveau 4 ou supérieur", "Force 13"] });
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
    expect(casting?.data).toMatchObject({ level: 2, school: "Evocation", components: ["V", "S", "M"], material: "une plume" });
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
    const { entry } = entries[0];
    expect(entry.source_raw.class).toEqual({ index: "fighter", name: "Fighter" });
    expect(entry.blocks.map((b) => b.block_type)).toEqual(["description", "subclass_features", "subclass_spellcasting", "custom_table"]);
    const features = entry.blocks[1].data as { features: { spells?: unknown[] }[] };
    expect(features.features[0].spells).toEqual([{ key: "shield", at_level: 3, always_prepared: true }]);
    expect(referencedSpellKeys([entry])).toEqual(["shield"]);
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
});
