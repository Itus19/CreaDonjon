// V4-53 — Transformation des fichiers de règles personnelles (data/personnel/,
// jamais dans Git, specs/ruleset-personnel.md §3.4) en fiches prêtes à écrire
// dans un ruleset `personal_reference`. Noyau pur : aucun accès réseau, aucun
// contenu de règle ici, seulement la forme. Le script
// scripts/importer-regles-personnelles.ts lit les fichiers et écrit en base.
//
// Le choix qui commande tout : chaque fiche reçoit un `source_raw` de même
// forme que celui du SRD (`classes: [{index}]`, `class: {index}`, `type` du
// don…). Toute la lecture existante (création de personnage, liste des
// règles, catalogue des dons par catégorie, sorts d'une classe) fonctionne
// alors sans un chemin de plus pour le contenu personnel.

import { vitessesDeLaPhrase } from "./vitessesCreature";
import { spellCastingV1ToV2 } from "./spellForm";
import { FEAT_CATEGORIES, prerequisitesV1ToV2 } from "../schemas/rule-blocks/featBlocks";
import type { ChoiceGrant } from "../schemas/rule-blocks/choices";
import { ABILITIES, type Ability } from "./abilities";
import { z } from "zod";
import { FACONS_DE_NAITRE } from "../worldgen/longevite";
import { validateBlockData, type BlockType, type EntryType } from "../schemas/rule-blocks";
import { subclassFeatureEntryKey } from "./subclass";

export interface PersonalBlock {
  block_type: BlockType;
  display: { label: string; layout: string; collapsed?: boolean };
  data: unknown;
  display_order: number;
}

export interface PersonalEntry {
  entry_key: string;
  entry_type: EntryType;
  name: string;
  /** Nom anglais, pour repérer un homonyme du SRD. */
  name_en: string | null;
  ai_digest: string;
  source_attribution: string;
  source_raw: Record<string, unknown>;
  blocks: PersonalBlock[];
  refs: never[];
}

export type PersonalFamily = "Feats" | "Spells" | "Monsters" | "Magic-Items" | "Subclasses" | "Backgrounds" | "Species" | "Traits" | "Substances" | "Dependence";

export const PERSONAL_FAMILIES: Record<PersonalFamily, { entryType: EntryType; label: string }> = {
  Feats: { entryType: "feature", label: "dons" },
  Spells: { entryType: "spell", label: "sorts" },
  Monsters: { entryType: "monster", label: "créatures" },
  "Magic-Items": { entryType: "magic_item", label: "objets magiques" },
  Subclasses: { entryType: "subclass", label: "sous-classes" },
  // V4-62 : un historique et une espèce ; les traits d'une espèce sont des
  // aptitudes à part, comme au SRD, que la fiche de l'espèce référence.
  Backgrounds: { entryType: "background", label: "historiques" },
  Species: { entryType: "species", label: "espèces" },
  Traits: { entryType: "feature", label: "traits d'espèce" },
  // V4-218 : une dose de substance, et la table des degrés de dépendance.
  Substances: { entryType: "item", label: "substances" },
  Dependence: { entryType: "rule", label: "table de dépendance" },
};

/** Une fiche importée mais à compléter : elle entre en base avec son nom, et le script la liste. */
export interface IncompleteEntry {
  family: PersonalFamily;
  entryKey: string;
  name: string;
  reason: string;
}

export interface RejectedRecord {
  family: PersonalFamily | null;
  entryKey: string;
  name: string;
  message: string;
}

export interface PersonalFileResult {
  entries: { family: PersonalFamily; entry: PersonalEntry }[];
  incomplete: IncompleteEntry[];
  rejected: RejectedRecord[];
}

// --------------------------------------------------------------------
// Lecture tolérante : seuls `index` et `name` sont exigés, le reste est lu
// champ par champ. Une entrée illisible est rejetée seule, jamais le fichier.
// --------------------------------------------------------------------

const zSlug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Clé invalide : minuscules, chiffres et tirets seulement.");
const zRecord = z.looseObject({ index: zSlug, name: z.string().min(1) });
type RawRecord = z.infer<typeof zRecord>;

function str(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : undefined;
}

function strList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string" && v.trim() !== "") : [];
}

function block(block_type: BlockType, label: string, layout: string, data: unknown, display_order: number, collapsed?: boolean): PersonalBlock {
  return { block_type, display: { label, layout, ...(collapsed ? { collapsed } : {}) }, data: validateBlockData(block_type, data), display_order };
}

/** Le texte entier, un segment par paragraphe (décision de l'auteur du 9 décembre : le texte va en base). */
function descriptionBlock(text: string): PersonalBlock {
  const segments = text
    .split(/\n+/)
    .map((p) => p.trim())
    .filter((p) => p !== "")
    .map((p) => ({ text: p }));
  return block("description", "Description", "prose", { segments }, 100);
}

/** Même échappatoire que l'import SRD : rien de la donnée source n'est perdu. */
function customTableBlock(raw: Record<string, unknown>): PersonalBlock {
  const rows = Object.entries(raw)
    .filter(([, value]) => value !== null && value !== undefined)
    .map(([field, value]) => ({
      field,
      value: typeof value === "string" || typeof value === "number" || typeof value === "boolean" ? String(value) : JSON.stringify(value),
    }));
  return block("custom_table", "Données brutes", "table", { columns: ["field", "value"], rows }, 900, true);
}

function digest(name: string, entryType: EntryType, text: string): string {
  const flat = text.replace(/\*\*/g, "").replace(/\s+/g, " ").trim();
  const full = `${name} (${entryType}) — ${flat}`;
  return full.length > 480 ? `${full.slice(0, 477)}...` : full;
}

const SCHOOL_NAMES: Record<string, string> = {
  abjuration: "Abjuration",
  conjuration: "Conjuration",
  divination: "Divination",
  enchantment: "Enchantment",
  evocation: "Evocation",
  illusion: "Illusion",
  necromancy: "Necromancy",
  transmutation: "Transmutation",
};

const CLASS_NAMES: Record<string, string> = {
  barbarian: "Barbarian",
  bard: "Bard",
  cleric: "Cleric",
  druid: "Druid",
  fighter: "Fighter",
  monk: "Monk",
  paladin: "Paladin",
  ranger: "Ranger",
  rogue: "Rogue",
  sorcerer: "Sorcerer",
  warlock: "Warlock",
  wizard: "Wizard",
};

const ABILITY_KEYS: Record<string, string> = { for: "str", dex: "dex", con: "con", int: "int", sag: "wis", cha: "cha" };

// --------------------------------------------------------------------
// Par famille
// --------------------------------------------------------------------

interface Built {
  entry: PersonalEntry;
  incomplete: string | null;
  /** V4-57 : les fiches qui naissent avec elle (les aptitudes d'une sous-classe). */
  extra?: PersonalEntry[];
}

function base(
  raw: RawRecord,
  entryType: EntryType,
  sourceRaw: Record<string, unknown>,
  text: string,
  blocks: PersonalBlock[]
): PersonalEntry {
  return {
    entry_key: raw.index,
    entry_type: entryType,
    name: raw.name,
    name_en: str(raw.name_en) ?? null,
    ai_digest: digest(raw.name, entryType, text || raw.name),
    source_attribution: str(raw.source) ?? "Référence personnelle",
    source_raw: sourceRaw,
    blocks: [...blocks, customTableBlock(sourceRaw)],
    refs: [],
  };
}

const ABILITY_FR: Readonly<Record<string, Ability>> = { for: "str", dex: "dex", con: "con", int: "int", sag: "wis", cha: "cha" };

/** V4-56 : « ability_increase » du fichier saisi (« for », « sag »…) en brique de hausse ; une faveur épique monte jusqu'à 30. */
export function featAbilityIncrease(value: unknown, category: string): ChoiceGrant | null {
  const options = strList(value).map((a) => ABILITY_FR[a] ?? (ABILITIES as readonly string[]).find((x) => x === a));
  if (options.length === 0 || options.some((o) => o === undefined)) return null;
  const abilities = options as Ability[];
  return {
    id: "ability",
    label: { fr: "Hausse de caractéristique", en: "Ability Score Increase" },
    from: { kind: "ability", ...(abilities.length < ABILITIES.length ? { options: abilities } : {}), increase: { amount: 1, ...(category === "epic-boon" ? { max: 30 } : {}) } },
  };
}

function buildFeat(raw: RawRecord): Built {
  const text = str(raw.description) ?? "";
  const blocks: PersonalBlock[] = [];
  if (text) blocks.push(descriptionBlock(text));
  // V4-56 : l'identité du don, ses prérequis en conditions et sa hausse de caractéristique en brique.
  const type = str(raw.type);
  const category = type && (FEAT_CATEGORIES as readonly string[]).includes(type) ? type : "general";
  blocks.push(block("feat", "Don", "chips", { category, ...(raw.repeatable === true ? { repeatable: {} } : {}) }, 110));
  const prerequisite = str(raw.prerequisite);
  if (prerequisite) blocks.push(block("prerequisites", "Prérequis", "chips", prerequisitesV1ToV2({ items: prerequisite.split(/,\s*/) }), 150));
  const hausse = featAbilityIncrease(raw.ability_increase, category);
  if (hausse) blocks.push(block("choices", "Choix", "key_values", { grants: [hausse] }, 160));
  return { entry: base(raw, "feature", { ...raw }, text, blocks), incomplete: text ? null : "description absente" };
}

function buildSpell(raw: RawRecord): Built {
  const description = str(raw.description) ?? "";
  const higher = str(raw.higher_level);
  const text = higher ? `${description}\n**Aux niveaux supérieurs.** ${higher}` : description;
  const school = str(raw.school)?.toLowerCase() ?? "unknown";
  const classes = strList(raw.classes).map((index) => ({ index, name: CLASS_NAMES[index] ?? index }));
  const level = typeof raw.level === "number" ? raw.level : Number(raw.level);
  if (!Number.isInteger(level) || level < 0 || level > 9) throw new Error(`niveau de sort illisible : ${String(raw.level)}`);
  const components = strList(raw.components).filter((c): c is "V" | "S" | "M" => c === "V" || c === "S" || c === "M");
  const sourceRaw: Record<string, unknown> = {
    ...raw,
    level,
    school: { index: school, name: SCHOOL_NAMES[school] ?? school },
    classes,
    desc: description ? [description] : [],
    ...(higher ? { higher_level: [higher] } : {}),
  };
  const blocks: PersonalBlock[] = [];
  if (text) blocks.push(descriptionBlock(text));
  blocks.push(
    block(
      "spell_casting",
      "Incantation",
      "key_values",
      // V4-55 : la fiche v2, par la même relecture que la base (textes français compris) ; classes et zone viennent du tableau brut.
      spellCastingV1ToV2(
        {
          level,
          school: SCHOOL_NAMES[school] ?? school,
          casting_time: str(raw.casting_time) ?? "",
          range: str(raw.range) ?? "",
          components,
          material: str(raw.material),
          duration: str(raw.duration) ?? "",
          concentration: raw.concentration === true,
          ritual: raw.ritual === true,
        },
        new Map([["custom_table", customTableBlock(sourceRaw).data]])
      ),
      200
    )
  );
  return { entry: base(raw, "spell", sourceRaw, text, blocks), incomplete: description ? null : "description absente" };
}

function buildMagicItem(raw: RawRecord): Built {
  const text = str(raw.description) ?? "";
  const attunement = raw.attunement;
  const restriction = typeof attunement === "string" ? str(attunement) : undefined;
  const sourceRaw: Record<string, unknown> = {
    ...raw,
    equipment_category: str(raw.type) ? { name: str(raw.type) } : undefined,
    rarity: str(raw.rarity) ? { name: str(raw.rarity) } : undefined,
    desc: text,
  };
  const blocks: PersonalBlock[] = [];
  if (text) blocks.push(descriptionBlock(text));
  blocks.push(
    block(
      "item_properties",
      "Propriétés",
      "key_values",
      {
        rarity: str(raw.rarity),
        requires_attunement: attunement === true || restriction !== undefined ? true : undefined,
        attunement_restriction: restriction,
        category: str(raw.type),
      },
      150
    )
  );
  return { entry: base(raw, "magic_item", sourceRaw, text, blocks), incomplete: text ? null : str(raw.a_completer) ?? "description absente" };
}

/** « Nom : texte » ou « Nom. texte » ; sans séparateur, la ligne entière sert de texte. */
function namedLine(line: string, fallbackName: string): { name: string; description: string } {
  const match = /^([^:.]{1,80}?)\s*[:.]\s+([\s\S]+)$/.exec(line);
  return match ? { name: match[1].trim(), description: match[2].trim() } : { name: fallbackName, description: line };
}

/** Un profil à valeurs fixes (flumph, modrons) devient un `stat_block` ; un esprit dont la CA dépend du sort reste en texte. */
function fixedStatBlock(raw: RawRecord): unknown | null {
  const ac = /^\s*(\d+)\b/.exec(str(raw.ac) ?? "");
  const hp = /^\s*(\d+)\s*\(([^)]+)\)/.exec(str(raw.hp) ?? "");
  const cr = /^\s*(\d+(?:\/\d+)?)\b/.exec(str(raw.cr) ?? "");
  const abilities = raw.abilities as Record<string, unknown> | undefined;
  if (!ac || !hp || !cr || !abilities) return null;
  const scores: Record<string, number> = {};
  for (const [fr, en] of Object.entries(ABILITY_KEYS)) {
    const value = abilities[fr];
    if (typeof value !== "number") return null;
    scores[en] = value;
  }
  const [num, den] = cr[1].split("/").map(Number);
  const challenge = den ? num / den : num;
  return {
    size: str(raw.size) ?? "",
    creature_type: str(raw.type) ?? "",
    alignment: str(raw.alignment),
    armor_class: Number(ac[1]),
    hit_points: Number(hp[1]),
    hit_dice: hp[2].trim(),
    // V4-60 : vitesses typées ; « 9 m, vol 18 m » se lit mode par mode.
    speed: vitessesDeLaPhrase(str(raw.speed) ?? ""),
    abilities: scores,
    damage_vulnerabilities: strList(raw.vulnerabilities),
    damage_resistances: strList(raw.resistances),
    damage_immunities: strList(raw.immunities),
    languages: str(raw.languages),
    challenge_rating: challenge,
    proficiency_bonus: challenge < 5 ? 2 : Math.min(9, 2 + Math.floor((Math.ceil(challenge) - 1) / 4)),
  };
}

function buildMonster(raw: RawRecord): Built {
  const lines: string[] = [];
  const header = [str(raw.type), str(raw.size), str(raw.alignment)].filter(Boolean).join(", ");
  if (header) lines.push(header);
  const facts: [string, unknown][] = [
    ["Classe d'armure", raw.ac],
    ["Points de vie", raw.hp],
    ["Vitesse", raw.speed],
    ["Initiative", raw.initiative],
    ["Sens", raw.senses],
    ["Langues", raw.languages],
    ["Facteur de puissance", raw.cr],
    ["Convoqué par", raw.summoned_by],
  ];
  for (const [label, value] of facts) if (str(value)) lines.push(`**${label}.** ${str(value)}`);
  for (const [label, key] of [["Vulnérabilités", "vulnerabilities"], ["Résistances", "resistances"], ["Immunités", "immunities"]] as const) {
    const list = strList(raw[key]);
    if (list.length > 0) lines.push(`**${label}.** ${list.join(", ")}`);
  }
  if (str(raw.note)) lines.push(str(raw.note)!);
  const text = lines.join("\n");

  const blocks: PersonalBlock[] = [descriptionBlock(text)];
  const stat = fixedStatBlock(raw);
  if (stat) blocks.push(block("stat_block", "Profil", "key_values", stat, 150));
  const traits = strList(raw.traits).map((l) => namedLine(l, "Trait"));
  if (traits.length > 0) blocks.push(block("traits", "Traits", "key_values", { traits }, 250));
  const actions = [
    ...strList(raw.actions).map((l) => namedLine(l, "Action")),
    ...strList(raw.bonus_actions).map((l) => {
      const n = namedLine(l, "Action bonus");
      return { name: `${n.name} (action Bonus)`, description: n.description };
    }),
    ...strList(raw.reactions).map((l) => {
      const n = namedLine(l, "Réaction");
      return { name: `${n.name} (réaction)`, description: n.description };
    }),
  ];
  if (actions.length > 0) blocks.push(block("actions", "Actions", "key_values", { actions }, 300));
  return { entry: base(raw, "monster", { ...raw }, text, blocks), incomplete: actions.length > 0 ? null : "aucune action" };
}

const zSubclassSpell = z.object({ key: z.string().min(1).nullable(), name: z.string().optional(), at_level: z.number().int().min(1).max(20), always_prepared: z.boolean().optional() });

/**
 * Une sous-classe et ses aptitudes (V4-57, ADR 0155) : chaque aptitude devient
 * une fiche `feature` (`<sous-classe>-<identifiant du nom>`), avec son texte et
 * ses sorts toujours préparés (`granted_spells`) ; la sous-classe la cite à
 * son niveau de classe.
 */
function buildSubclass(raw: RawRecord): Built {
  const cls = raw.class as { index?: unknown } | undefined;
  const classKey = str(cls?.index);
  if (!classKey) throw new Error("classe parente absente (champ class.index)");
  const intro = [str(raw.summary), str(raw.description)].filter(Boolean).join("\n");
  const rawFeatures = Array.isArray(raw.features) ? (raw.features as Record<string, unknown>[]) : [];
  const missingSpells: string[] = [];
  const classRef = { index: classKey, name: CLASS_NAMES[classKey] ?? classKey };
  const features = rawFeatures.map((f) => {
    const spells = (Array.isArray(f.spells) ? f.spells : []).map((s) => zSubclassSpell.parse(s));
    for (const s of spells) if (!s.key) missingSpells.push(s.name ?? "?");
    const granted = spells.filter((s) => s.key).map((s) => ({ key: s.key as string, at_level: s.at_level, always_prepared: s.always_prepared ?? true }));
    const name = str(f.name) ?? "";
    const level = Number(f.level);
    const description = str(f.description) ?? "";
    const featureRaw: RawRecord = { index: subclassFeatureEntryKey(raw.index, name), name, source: raw.source };
    const blocks: PersonalBlock[] = [descriptionBlock(description || name)];
    if (granted.length > 0) blocks.push(block("granted_spells", "Sorts toujours préparés", "table", { spells: granted }, 140));
    const entry = base(featureRaw, "feature", { index: featureRaw.index, name, level, class: classRef, subclass: { index: raw.index, name: raw.name } }, description, blocks);
    return { level, entry };
  });
  const blocks: PersonalBlock[] = [];
  if (intro) blocks.push(descriptionBlock(intro));
  blocks.push(block("subclass_features", "Aptitudes", "progression_table", { features: features.map((f) => ({ feature: f.entry.entry_key, level: f.level })) }, 150));
  if (raw.spellcasting) blocks.push(block("subclass_spellcasting", "Incantation", "key_values", raw.spellcasting, 160));
  const text = [intro, ...features.map((f) => `${f.entry.name} (niveau ${f.level})`)].join("\n");
  const incomplete =
    features.length === 0 ? "aucune aptitude" : missingSpells.length > 0 ? `sorts sans clé : ${missingSpells.join(", ")}` : null;
  return {
    entry: base(raw, "subclass", { ...raw, class: classRef }, text, blocks),
    incomplete,
    extra: features.map((f) => f.entry),
  };
}

/**
 * V4-57 : la conversion des sous-classes déjà en base
 * (`scripts/convertir-sous-classes-v4-57.ts`) repasse par la même fabrique que
 * l'import, d'après la fiche brute rangée dans `source_raw`.
 */
export function buildPersonalSubclass(raw: unknown): { entry: PersonalEntry; features: PersonalEntry[]; incomplete: string | null } {
  const built = buildSubclass(zRecord.parse(raw));
  return { entry: built.entry, features: built.extra ?? [], incomplete: built.incomplete };
}

// --------------------------------------------------------------------
// Historiques, espèces et traits (V4-62)
// --------------------------------------------------------------------

const zAbility = z.enum(["str", "dex", "con", "int", "wis", "cha"]);
const zEquipmentOption = z.object({
  label: z.string().min(1),
  items: z.array(z.object({ label: z.string().min(1), quantity: z.number().int().positive(), key: zSlug.optional() })),
  gold: z.number().int().nonnegative().optional(),
});
const zBackgroundFields = z.object({
  ability_scores: z.array(zAbility).length(3, "un historique porte exactement trois caractéristiques"),
  feat: z.object({ index: zSlug, name: z.string().optional(), note: z.string().optional() }, { error: "don d'origine absent (champ feat.index)" }),
  skills: z.array(zSlug),
  tool: z.object({ index: z.string().regex(/^tool-[a-z0-9-]+$/), name: z.string().min(1) }).optional(),
  tool_choice: z.string().min(1).optional(),
  equipment: z.array(zEquipmentOption).min(1, "équipement de départ absent (au moins une option)"),
  /** Réponses imposées à un choix d'une autre fiche, comme l'Acolyte du SRD : `{"magic-initiate.list": ["druid"]}`. */
  presets: z.record(z.string().min(1), z.array(z.string().min(1)).min(1)).optional(),
});

/**
 * Forme SRD de `source_raw` (ce que lisent `mapBackgroundModifiers`,
 * `extractBackgroundFeat`, `extractBackgroundAbilityScores` et
 * `mapProficiencies` via la table brute), plus le bloc `background` pour
 * l'affichage et les personnages tirés. Un outil au choix reste un choix
 * (`proficiency_choices`), jamais une maîtrise fixe inventée.
 */
function buildBackground(raw: RawRecord): Built {
  const fields = zBackgroundFields.parse(raw);
  const text = str(raw.description) ?? "";
  const proficiencies = [
    ...fields.skills.map((skill) => ({ index: `skill-${skill}`, name: `Skill: ${skill}` })),
    ...(fields.tool ? [fields.tool] : []),
  ];
  const { feat } = fields;
  const sourceRaw: Record<string, unknown> = {
    ...raw,
    ability_scores: fields.ability_scores.map((a) => ({ index: a, name: a.toUpperCase() })),
    feat: { index: feat.index, ...(feat.name ? { name: feat.name } : {}), ...(feat.note ? { note: feat.note } : {}) },
    proficiencies,
    ...(fields.tool_choice ? { proficiency_choices: [{ desc: fields.tool_choice, choose: 1, type: "proficiencies" }] } : {}),
  };
  const equipmentOptions = fields.equipment.map((opt) => ({
    label: opt.label,
    items: opt.items.map((it) => ({ ...(it.key ? { ref: { kind: "rule" as const, key: it.key } } : {}), label: it.label, quantity: it.quantity })),
    ...(opt.gold !== undefined ? { gold: { value: opt.gold, unit: "gp" } } : {}),
  }));
  const blocks: PersonalBlock[] = [];
  if (text) blocks.push(descriptionBlock(text));
  blocks.push(
    block(
      "background",
      "Historique",
      "key_values",
      {
        ability_scores: fields.ability_scores,
        feat: { kind: "rule", key: feat.index },
        skill_proficiencies: fields.skills.map((s) => s.replace(/-/g, "_")),
        tool_proficiency: fields.tool?.name ?? fields.tool_choice,
        equipment_options: equipmentOptions,
      },
      150
    )
  );
  if (fields.presets) blocks.push(block("choices", "Choix", "key_values", { grants: [], presets: fields.presets }, 170));
  return { entry: base(raw, "background", sourceRaw, text, blocks), incomplete: text ? null : "description absente" };
}

const zSpeciesFields = z.object({
  type: z.string().optional(),
  size: z.string().optional(),
  sizes: z.array(z.object({ label: z.string().min(1), range: z.string().optional() })).optional(),
  speed: z.number().positive({ error: "vitesse absente (en pieds, comme le SRD)" }).optional(),
  lifespan: z.string().optional(),
  adult_age: z.number().int().min(1).max(5_000).optional(),
  births: z.enum(FACONS_DE_NAITRE).optional(),
  traits: z.array(zSlug),
  /** V4-58 : une fiche de lignage nomme son espèce ; elle n'a alors ni taille ni vitesse à elle. */
  lineage_of: zSlug.optional(),
}).refine((f) => f.speed !== undefined || f.lineage_of !== undefined, { message: "vitesse absente (en pieds, comme le SRD)", path: ["speed"] });

/** Une espèce : ses traits sont des fiches à part (famille `Traits`, ou officielles comme `darkvision-60`), référencées. */
function buildSpecies(raw: RawRecord): Built {
  const fields = zSpeciesFields.parse(raw);
  const text = str(raw.description) ?? "";
  const sourceRaw: Record<string, unknown> = {
    ...raw,
    ...(fields.speed !== undefined ? { speed: fields.speed } : {}),
    traits: fields.traits.map((index) => ({ index })),
    // Le sommaire et la création de personnage nichent un lignage sous son espèce par `source_raw.species`, comme au SRD.
    ...(fields.lineage_of ? { species: { index: fields.lineage_of } } : {}),
  };
  const blocks: PersonalBlock[] = [];
  if (text) blocks.push(descriptionBlock(text));
  blocks.push(
    block(
      "species_traits",
      "Traits",
      "key_values",
      {
        ...(fields.lineage_of ? { lineage_of: { kind: "rule", key: fields.lineage_of } } : {}),
        creature_type: fields.type?.toLowerCase(),
        sizes: fields.sizes,
        ...(fields.speed !== undefined ? { speed: { value: fields.speed, unit: "ft" } } : {}),
        lifespan: fields.lifespan,
        adult_age: fields.adult_age,
        births: fields.births,
        traits: fields.traits.map((key) => ({ kind: "rule", key })),
      },
      150
    )
  );
  return { entry: base(raw, "species", sourceRaw, text, blocks), incomplete: fields.traits.length > 0 ? null : "aucun trait" };
}

/** Un trait d'espèce : une aptitude sans `type` de don (elle n'entre donc pas au catalogue des dons), rattachée à son espèce. */
function buildTrait(raw: RawRecord): Built {
  const text = str(raw.description) ?? "";
  const species = strList(raw.species).map((index) => ({ index }));
  const blocks: PersonalBlock[] = text ? [descriptionBlock(text)] : [];
  return { entry: base(raw, "feature", { ...raw, species }, text, blocks), incomplete: text ? null : "description absente" };
}

/** V4-218 : `substance` et `cost` ont déjà la forme de leur bloc ; Zod refuse une fiche mal saisie. */
function buildSubstance(raw: RawRecord): Built {
  const text = str(raw.description) ?? "";
  const blocks: PersonalBlock[] = text ? [descriptionBlock(text)] : [];
  if (raw.cost !== undefined) blocks.push(block("item_properties", "Propriétés", "key_values", { cost: raw.cost, category: "Substance" }, 150));
  blocks.push(block("substance", "Substance", "key_values", raw.substance, 200));
  return { entry: base(raw, "item", { ...raw }, text, blocks), incomplete: text ? null : "description absente" };
}

function buildDependence(raw: RawRecord): Built {
  const text = str(raw.description) ?? "";
  const blocks: PersonalBlock[] = text ? [descriptionBlock(text)] : [];
  blocks.push(block("dependence", "Degrés de dépendance", "table", raw.dependence, 200));
  return { entry: base(raw, "rule", { ...raw }, text, blocks), incomplete: text ? null : "description absente" };
}

const BUILDERS: Record<PersonalFamily, (raw: RawRecord) => Built> = {
  Feats: buildFeat,
  Spells: buildSpell,
  Monsters: buildMonster,
  "Magic-Items": buildMagicItem,
  Subclasses: buildSubclass,
  Backgrounds: buildBackground,
  Species: buildSpecies,
  Traits: buildTrait,
  Substances: buildSubstance,
  Dependence: buildDependence,
};

function isFamily(key: string): key is PersonalFamily {
  return key in PERSONAL_FAMILIES;
}

/**
 * Un fichier de `data/personnel/` : un objet dont chaque clé de famille
 * (`Feats`, `Spells`…) porte une liste. `A-completer` porte des entrées de la
 * famille principale du fichier, encore sans texte : importées avec leur nom
 * et signalées. Toute autre clé (`_lisezmoi`) est ignorée.
 */
export function transformPersonalFile(content: unknown): PersonalFileResult {
  const result: PersonalFileResult = { entries: [], incomplete: [], rejected: [] };
  if (!content || typeof content !== "object" || Array.isArray(content)) {
    result.rejected.push({ family: null, entryKey: "?", name: "?", message: "Le fichier n'est pas un objet JSON." });
    return result;
  }
  const record = content as Record<string, unknown>;
  const mainFamily = Object.keys(record).find(isFamily) ?? null;
  const lists: [PersonalFamily | null, unknown, boolean][] = Object.entries(record).flatMap(([key, value]): [PersonalFamily | null, unknown, boolean][] => {
    if (isFamily(key)) return [[key, value, false]];
    if (key === "A-completer") return [[mainFamily, value, true]];
    return [];
  });

  for (const [family, list, toComplete] of lists) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      const name = (item as { name?: unknown })?.name;
      const index = (item as { index?: unknown })?.index;
      const label = { entryKey: typeof index === "string" ? index : "?", name: typeof name === "string" ? name : "?" };
      if (!family) {
        result.rejected.push({ family: null, ...label, message: `Famille inconnue : le fichier n'a aucune de ces clés : ${Object.keys(PERSONAL_FAMILIES).join(", ")}.` });
        continue;
      }
      try {
        const raw = zRecord.parse(item);
        const built = BUILDERS[family](raw);
        result.entries.push({ family, entry: built.entry });
        for (const extra of built.extra ?? []) result.entries.push({ family, entry: extra });
        const reason = toComplete ? (str(raw.a_completer) ?? "à compléter") : built.incomplete;
        if (reason) result.incomplete.push({ family, entryKey: raw.index, name: raw.name, reason });
      } catch (error) {
        const message = error instanceof z.ZodError ? (error.issues[0]?.message ?? "Donnée invalide.") : error instanceof Error ? error.message : String(error);
        result.rejected.push({ family, ...label, message });
      }
    }
  }
  return result;
}

// --------------------------------------------------------------------
// Doublons : jamais deux fiches pour la même règle
// --------------------------------------------------------------------

/**
 * « Tasha's Hideous Laughter » et « Hideous Laughter » sont le même sort : le
 * possessif d'un auteur ne compte pas, mais seulement pour un sort (« Mariner's
 * Armor » n'est pas « Armor »).
 */
export function normalizeEnglishName(name: string, entryType?: string): string {
  const lower = name.toLowerCase();
  return (entryType === "spell" ? lower.replace(/^[a-z]+['’]s\s+/, "") : lower).replace(/[^a-z0-9]+/g, " ").trim();
}

const FEAT_TYPES = new Set(["origin", "general", "fighting-style", "epic-boon"]);

export interface ExistingEntry {
  key: string;
  entryType: string;
  /** Nom source (anglais pour le SRD). */
  name: string | null;
  /** `source_raw.type` : la catégorie d'un don (« general »…), ou le type d'une créature. */
  rawType?: string | null;
}

export type ConflictReason = "official_key" | "official_name" | "homebrew_key";

export interface Conflict {
  entryKey: string;
  name: string;
  reason: ConflictReason;
  /** La fiche existante en cause. */
  existingKey: string;
}

/**
 * Les fiches à ne pas écrire : même clé ou même nom anglais qu'une fiche
 * officielle (les homonymes du SRD français, comme « Fou rire de Tasha »),
 * ou même clé qu'une fiche maison saisie à la main dans la variante. Le
 * script les liste et l'auteur tranche ; rien n'est écrasé en silence.
 * `replaceHomebrew` : les fiches maison que l'auteur accepte de remplacer.
 */
export function findConflicts(
  entries: readonly PersonalEntry[],
  official: readonly ExistingEntry[],
  homebrewKeys: ReadonlySet<string>,
  replaceHomebrew: ReadonlySet<string> = new Set()
): Conflict[] {
  const officialKeys = new Set(official.map((e) => e.key));
  const officialByName = new Map<string, string>();
  for (const e of official) {
    // Un don ne se compare qu'aux dons : « Lucky » est aussi un trait d'espèce, de même type `feature`.
    if (!e.name || (e.entryType === "feature" && !FEAT_TYPES.has(e.rawType ?? ""))) continue;
    officialByName.set(`${e.entryType}:${normalizeEnglishName(e.name, e.entryType)}`, e.key);
  }

  const conflicts: Conflict[] = [];
  for (const entry of entries) {
    if (officialKeys.has(entry.entry_key)) {
      conflicts.push({ entryKey: entry.entry_key, name: entry.name, reason: "official_key", existingKey: entry.entry_key });
      continue;
    }
    const sameName = entry.name_en ? officialByName.get(`${entry.entry_type}:${normalizeEnglishName(entry.name_en, entry.entry_type)}`) : undefined;
    if (sameName) {
      conflicts.push({ entryKey: entry.entry_key, name: entry.name, reason: "official_name", existingKey: sameName });
      continue;
    }
    if (homebrewKeys.has(entry.entry_key) && !replaceHomebrew.has(entry.entry_key)) {
      conflicts.push({ entryKey: entry.entry_key, name: entry.name, reason: "homebrew_key", existingKey: entry.entry_key });
    }
  }
  return conflicts;
}

/**
 * Une clé déjà prise par une fiche officielle d'un AUTRE type (la sous-classe
 * « assassin » et le monstre « assassin ») : la fiche personnelle prend le
 * suffixe de son type, comme le fait l'import du SRD. Sans cela, elle
 * masquerait la fiche officielle dans la chaîne. Même type : c'est un vrai
 * doublon, laissé à `findConflicts`.
 */
export function disambiguateKeys(entries: PersonalEntry[], official: readonly ExistingEntry[]): { from: string; to: string }[] {
  const typeByKey = new Map(official.map((e) => [e.key, e.entryType]));
  const renamed: { from: string; to: string }[] = [];
  for (const entry of entries) {
    const officialType = typeByKey.get(entry.entry_key);
    if (officialType && officialType !== entry.entry_type) {
      const from = entry.entry_key;
      const to = `${from}-${entry.entry_type}`;
      renamed.push({ from, to });
      entry.entry_key = to;
      // V4-197 : une sous-classe emmène ses aptitudes (`<sous-classe>-<nom>`) et les renvois de sa progression,
      // sinon la sous-classe suffixée citerait des aptitudes neuves et laisserait les siennes orphelines.
      if (entry.entry_type === "subclass") renommerAptitudes(entries, entry, from, to, renamed);
    }
  }
  return renamed;
}

function renommerAptitudes(entries: PersonalEntry[], sousClasse: PersonalEntry, from: string, to: string, renamed: { from: string; to: string }[]): void {
  const nouvelles = new Map<string, string>();
  for (const e of entries) {
    const sc = e.source_raw.subclass as { index?: unknown; name?: unknown } | undefined;
    if (e.entry_type !== "feature" || sc?.index !== from || !e.entry_key.startsWith(`${from}-`)) continue;
    const cle = `${to}${e.entry_key.slice(from.length)}`;
    nouvelles.set(e.entry_key, cle);
    renamed.push({ from: e.entry_key, to: cle });
    e.entry_key = cle;
    e.source_raw = { ...e.source_raw, index: cle, subclass: { ...sc, index: to } };
  }
  sousClasse.blocks = sousClasse.blocks.map((b) => {
    if (b.block_type !== "subclass_features") return b;
    const data = b.data as { features: { feature: string; level: number }[] };
    return { ...b, data: { ...data, features: data.features.map((f) => ({ ...f, feature: nouvelles.get(f.feature) ?? f.feature })) } };
  });
}

/** Clés de fiche présentes deux fois dans le lot (deux fichiers, ou deux entrées d'un même fichier). */
export function duplicateKeys(entries: readonly PersonalEntry[]): string[] {
  const seen = new Set<string>();
  const dup = new Set<string>();
  for (const e of entries) {
    if (seen.has(e.entry_key)) dup.add(e.entry_key);
    seen.add(e.entry_key);
  }
  return [...dup];
}

/**
 * Clés de fiche citées par le lot : sorts toujours préparés d'une
 * sous-classe, don et objets d'un historique, traits d'une espèce. Le
 * script vérifie qu'elles existent dans la chaîne.
 */
export function referencedRuleKeys(entries: readonly PersonalEntry[]): string[] {
  const keys = new Set<string>();
  for (const e of entries) {
    for (const b of e.blocks) {
      if (b.block_type === "granted_spells") {
        const data = b.data as { spells: { key: string }[] };
        for (const s of data.spells) keys.add(s.key);
      } else if (b.block_type === "background") {
        const data = b.data as { feat: { key: string }; equipment_options: { items: { ref?: { key: string } }[] }[] };
        keys.add(data.feat.key);
        for (const o of data.equipment_options) for (const it of o.items) if (it.ref) keys.add(it.ref.key);
      } else if (b.block_type === "species_traits") {
        const data = b.data as { traits: { key: string }[] };
        for (const t of data.traits) keys.add(t.key);
      }
    }
  }
  return [...keys];
}

// --------------------------------------------------------------------
// V4-197 — La mécanique saisie à part : un fichier `mecanique-*.json` du
// dossier personnel, de même forme que les fichiers de briques du SRD
// (`data/srd/modifiers-2024.json`, `choices-2024.json`, `triggers-2024.json`,
// `playable-2024.json`) mais réunis par fiche. L'import les pose sur la fiche
// importée de même clé, sous les mêmes libellés et au même rang que l'import
// du SRD : une aptitude personnelle se joue alors par le même moteur.
// --------------------------------------------------------------------

/** Les briques d'une fiche, telles qu'on les saisit (chaque clé optionnelle). */
export interface MecaniqueSaisie {
  modifiers?: unknown[];
  auras?: unknown[];
  patches?: unknown[];
  grants?: unknown[];
  presets?: Record<string, string[]>;
  triggers?: unknown[];
  resources?: unknown;
  activation?: unknown;
  coverage?: unknown;
  /** V4-211 : ce que la règle propose au moment d'un jet (bloc `roll_options`). */
  roll_options?: unknown;
  /** V4-197 (Adversité diminuée) : les sauvegardes que ses règles changent (bloc `forced_save_failures`). */
  forced_save_failures?: unknown;
  /** Une sous-classe : ses colonnes propres (dés psioniques), fusionnées dans son bloc `subclass_features`, ses renvois gardés. */
  subclass_columns?: { columns?: unknown[]; rows?: unknown[] };
  /** V4-197 (Maître télékinétique) : les sorts accordés repris en entier (lancer gratuit, caractéristique), à la place de ceux du texte. */
  granted_spells?: unknown;
  /**
   * V4-197 (Compagnon primitif) : une créature, son profil entier (`stat_block`, formules de convocation comprises) et
   * ses actions chiffrées (`creature_actions`), à la place de ceux que le texte ne donne pas (« 13 + votre Sagesse »).
   */
  stat_block?: unknown;
  creature_actions?: unknown[];
  /** V4-258 : ses traits, avec ce qu'ils font durer sur elle une fois convoquée (`passive`). */
  creature_traits?: unknown[];
  /**
   * V4-247 : un sort, sa charge d'effets entière (bloc `effects`, forme 2, comme `payload` de `spell-effects-2024.json`),
   * sa montée en puissance (`scaling` : la table, par l'emplacement ou, pour un sort mineur, par le niveau du personnage)
   * et sa zone (`area`, en mètres), fusionnée dans son bloc `spell_casting`.
   */
  effects?: unknown;
  scaling?: { axis?: "slot_level" | "character_level"; table: Record<string, string> };
  area?: unknown;
}

const RANGS: Record<"modifiers" | "choices" | "triggers" | "resources" | "activation" | "roll_options" | "forced_save_failures" | "coverage", { label: string; order: number }> = {
  modifiers: { label: "Modificateurs", order: 190 },
  choices: { label: "Choix", order: 195 },
  triggers: { label: "Déclencheurs", order: 200 },
  resources: { label: "Ressources", order: 210 },
  activation: { label: "Activations", order: 220 },
  roll_options: { label: "Options au jet", order: 222 },
  forced_save_failures: { label: "Échecs automatiques", order: 225 },
  coverage: { label: "Couverture", order: 230 },
};

function blocsSaisis(m: MecaniqueSaisie): PersonalBlock[] {
  const blocs: PersonalBlock[] = [];
  const plein = (l: unknown[] | undefined): l is unknown[] => Array.isArray(l) && l.length > 0;
  if (Array.isArray(m.modifiers) || plein(m.auras) || plein(m.patches)) {
    const data = { modifiers: m.modifiers ?? [], ...(plein(m.auras) ? { auras: m.auras } : {}), ...(plein(m.patches) ? { patches: m.patches } : {}) };
    blocs.push(block("modifiers", RANGS.modifiers.label, "key_values", data, RANGS.modifiers.order));
  }
  if (plein(m.grants) || m.presets) blocs.push(block("choices", RANGS.choices.label, "key_values", { grants: m.grants ?? [], ...(m.presets ? { presets: m.presets } : {}) }, RANGS.choices.order));
  if (plein(m.triggers)) blocs.push(block("triggers", RANGS.triggers.label, "key_values", { triggers: m.triggers }, RANGS.triggers.order));
  for (const type of ["resources", "activation", "roll_options", "forced_save_failures", "coverage"] as const) {
    if (m[type] !== undefined) blocs.push(block(type, RANGS[type].label, "key_values", m[type], RANGS[type].order));
  }
  if (m.granted_spells !== undefined) blocs.push(block("granted_spells", "Sorts toujours préparés", "table", m.granted_spells, 140));
  if (m.stat_block !== undefined) blocs.push(block("stat_block", "Profil", "key_values", m.stat_block, 150));
  if (plein(m.creature_traits)) blocs.push(block("traits", "Traits", "key_values", { traits: m.creature_traits }, 250));
  if (plein(m.creature_actions)) blocs.push(block("actions", "Actions", "key_values", { actions: m.creature_actions }, 300));
  if (m.effects !== undefined) blocs.push(block("effects", "Effets", "formula_list", m.effects, 300));
  if (m.scaling !== undefined) {
    const table = m.scaling.table ?? {};
    const data = { axis: m.scaling.axis ?? "slot_level", base: Number(Object.keys(table)[0] ?? 1), rule: null, table };
    blocs.push(block("scaling", "Montée en puissance", "progression_table", data, 400));
  }
  return blocs;
}

/**
 * Pose sur chaque fiche du lot les briques saisies pour sa clé (une brique de
 * même type est remplacée, jamais doublée), blocs triés par rang. Une brique
 * mal écrite arrête l'import en nommant sa fiche (même règle que l'import du
 * SRD) ; une clé sans fiche dans le lot est rendue dans `inconnues`. Les clés
 * qui commencent par `_` (`_lisezmoi`, `_regle`) sont des commentaires.
 */
export function appliquerMecanique(entries: PersonalEntry[], saisie: Record<string, unknown>): { inconnues: string[] } {
  const parCle = new Map(entries.map((e) => [e.entry_key, e]));
  const inconnues: string[] = [];
  for (const [cle, valeur] of Object.entries(saisie)) {
    if (cle.startsWith("_")) continue;
    const entry = parCle.get(cle);
    if (!entry) {
      inconnues.push(cle);
      continue;
    }
    let blocs: PersonalBlock[];
    try {
      blocs = blocsSaisis((valeur ?? {}) as MecaniqueSaisie);
    } catch (error) {
      throw new Error(`Mécanique de ${cle} : ${error instanceof Error ? error.message : String(error)}`);
    }
    const colonnes = (valeur as MecaniqueSaisie | null)?.subclass_columns;
    if (colonnes) {
      const i = entry.blocks.findIndex((b) => b.block_type === "subclass_features");
      if (i < 0) throw new Error(`Mécanique de ${cle} : des colonnes de sous-classe sur une fiche sans bloc d'aptitudes.`);
      const actuel = entry.blocks[i]!;
      try {
        const nouveau = block("subclass_features", actuel.display.label, actuel.display.layout, { ...(actuel.data as Record<string, unknown>), ...colonnes }, actuel.display_order);
        entry.blocks = entry.blocks.map((b, j) => (j === i ? nouveau : b));
      } catch (error) {
        throw new Error(`Mécanique de ${cle} : ${error instanceof Error ? error.message : String(error)}`);
      }
    }
    const zone = (valeur as MecaniqueSaisie | null)?.area;
    if (zone !== undefined) {
      const i = entry.blocks.findIndex((b) => b.block_type === "spell_casting");
      if (i < 0) throw new Error(`Mécanique de ${cle} : une zone sur une fiche sans bloc d'incantation.`);
      const actuel = entry.blocks[i]!;
      try {
        const nouveau = block("spell_casting", actuel.display.label, actuel.display.layout, { ...(actuel.data as Record<string, unknown>), area: zone }, actuel.display_order);
        entry.blocks = entry.blocks.map((b, j) => (j === i ? nouveau : b));
      } catch (error) {
        throw new Error(`Mécanique de ${cle} : ${error instanceof Error ? error.message : String(error)}`);
      }
    }
    const types = new Set(blocs.map((b) => b.block_type));
    entry.blocks = [...entry.blocks.filter((b) => !types.has(b.block_type)), ...blocs].sort((a, b) => a.display_order - b.display_order);
  }
  return { inconnues };
}
