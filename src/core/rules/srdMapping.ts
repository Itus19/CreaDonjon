import { SKILLS, type Ability, type Modifier } from "./sheet";
import { formatFormulaNode } from "../formula/format";
import { proprietesDeJetLourdes } from "./armesEtArmures";
import type {
  ActionsBlockData,
  ArmorBlockData,
  BackgroundBlockData,
  LegendaryActionsBlockData,
  Quantity,
  StatBlockBlockData,
  TraitsBlockData,
  WeaponBlockData,
} from "../schemas/rule-blocks";
import type { StatblockBlockData } from "../schemas/blocks/statblock";
import type { ActionEntry } from "../schemas/rule-blocks/blocks";
import { vitessesDe, vitessesEnPhrase } from "./vitessesCreature";

/**
 * Traduction des donnees SRD deja importees (ruleset_entries, V1-A1/A2)
 * vers les formes attendues par `characterSheet()` (V1-B1). Aucune
 * dependance reseau ici : ce module ne fait que lire des objets deja en
 * memoire (fonctions pures, testees).
 *
 * Les entrees SRD stockent leurs champs mecaniques dans un bloc
 * `custom_table` en paires {field, value}, chaque valeur etant le JSON
 * source (5e-bits) tel quel, en chaine — cf. specs/regles-blocs.md §5,
 * "l'echappatoire". `parseCustomTableFields` les redeserialise en objet
 * plat. Les noms de champs different parfois entre le SRD 2014 et 2024
 * (ex. `ability_bonuses` disparait en 2024, `starting_proficiencies`
 * devient `proficiencies`) — chaque extracteur tolere l'absence plutot que
 * d'echouer.
 */

const ABILITY_KEYS = new Set<Ability>(["str", "dex", "con", "int", "wis", "cha"]);

function isAbility(value: unknown): value is Ability {
  return typeof value === "string" && ABILITY_KEYS.has(value as Ability);
}

function skillKeyFromIndex(index: string): string | null {
  if (!index.startsWith("skill-")) return null;
  return index.slice("skill-".length).replace(/-/g, "_");
}

function tryParseJson(value: unknown): unknown {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value);
  } catch {
    // catch-attendu : une cellule du SRD est souvent du texte simple, pas du JSON ; elle reste alors telle quelle.
    return value;
  }
}

export interface CustomTableRow {
  field: string;
  value: unknown;
}
export type ParsedFields = Record<string, unknown>;

export function parseCustomTableFields(rows: readonly CustomTableRow[]): ParsedFields {
  const result: ParsedFields = {};
  for (const row of rows) result[row.field] = tryParseJson(row.value);
  return result;
}

/** Couche 2 (§B4) : bonus de caracteristique et vitesse d'une espece. `ability_bonuses` absent (SRD 2024) => aucun modificateur de caracteristique, pas une erreur. */
export function mapSpeciesModifiers(fields: ParsedFields, source: string, label: string): Modifier[] {
  const modifiers: Modifier[] = [];

  const bonuses = fields.ability_bonuses;
  if (Array.isArray(bonuses)) {
    for (const b of bonuses as { ability_score?: { index?: string }; bonus?: number }[]) {
      const ability = b.ability_score?.index;
      if (isAbility(ability) && typeof b.bonus === "number") {
        modifiers.push({ target: `ability.${ability}`, op: "add", value: b.bonus, layer: 2, source, label });
      }
    }
  }

  const speed = fields.speed;
  if (typeof speed === "number") {
    modifiers.push({ target: "speed", op: "set", value: speed, layer: 2, source, label });
  }

  return modifiers;
}

export interface ClassCore {
  hitDie: number;
  savingThrowProficiencies: Ability[];
}

/** De de vie et maitrises de jets de sauvegarde d'une classe. */
export function mapClassCore(fields: ParsedFields): ClassCore {
  const hitDie = typeof fields.hit_die === "number" ? fields.hit_die : 6;
  const savesRaw = fields.saving_throws;
  const savingThrowProficiencies = Array.isArray(savesRaw)
    ? (savesRaw as { index?: string }[]).map((s) => s.index).filter(isAbility)
    : [];
  return { hitDie, savingThrowProficiencies };
}

/** Caracteristique d'incantation d'une classe, `null` si elle n'en lance pas. */
export function mapClassSpellcastingAbility(fields: ParsedFields): Ability | null {
  const spellcasting = fields.spellcasting as { spellcasting_ability?: { index?: string } } | undefined;
  const ability = spellcasting?.spellcasting_ability?.index;
  return isAbility(ability) ? ability : null;
}

export interface ProgressionRow {
  level: number;
  features?: { feature: string }[];
  [key: string]: unknown;
}

/**
 * V3.1-129 (ADR 0060 §1) — les colonnes CHIFFRÉES d'une progression, par
 * niveau de classe, pour `column.<clé>` (Conduit divin, Rage…). Seules les
 * valeurs numériques passent : un booléen ou un texte n'a pas de sens dans
 * une formule de maximum.
 */
export function progressionColumns(rows: readonly ProgressionRow[]): Record<number, Record<string, number>> {
  const out: Record<number, Record<string, number>> = {};
  for (const row of rows) {
    const cols: Record<string, number> = {};
    for (const [key, value] of Object.entries(row)) {
      if (key === "level" || key === "features") continue;
      if (typeof value === "number" && Number.isFinite(value)) cols[key] = value;
    }
    if (Object.keys(cols).length > 0) out[row.level] = cols;
  }
  return out;
}

const MAX_SPELL_SLOT_LEVEL = 9;

/** Table d'emplacements de sort par niveau de classe, lue dans les colonnes `spellcasting_spell_slots_level_N` du bloc `class_progression` (deja importe, V1-A1). */
export function extractSlotsByLevel(rows: readonly ProgressionRow[]): Record<number, Record<number, number>> {
  const bySlotLevel: Record<number, Record<number, number>> = {};
  for (const row of rows) {
    const slots: Record<number, number> = {};
    for (let slotLevel = 1; slotLevel <= MAX_SPELL_SLOT_LEVEL; slotLevel++) {
      const value = row[`spellcasting_spell_slots_level_${slotLevel}`];
      if (typeof value === "number" && value > 0) slots[slotLevel] = value;
    }
    if (Object.keys(slots).length > 0) bySlotLevel[row.level] = slots;
  }
  return bySlotLevel;
}

/**
 * Cles de feature accordees jusqu'a un niveau donne (colonne `features` du
 * bloc `class_progression`) — affichage uniquement, ces cles n'ont pas
 * forcement leurs propres modificateurs. `fromLevelExclusive` (V2-G1,
 * montee de niveau accompagnee) restreint a la tranche (fromLevelExclusive,
 * level] — ce qu'une montee de niveau debloque de neuf, sans rejouer ce
 * qui l'etait deja. Defaut 0 : comportement inchange pour les appelants
 * existants (construction depuis zero).
 */
export function extractFeatureKeysUpToLevel(
  rows: readonly ProgressionRow[],
  level: number,
  fromLevelExclusive = 0
): string[] {
  const keys: string[] = [];
  for (const row of rows) {
    if (row.level > fromLevelExclusive && row.level <= level) {
      for (const f of row.features ?? []) keys.push(f.feature);
    }
  }
  return keys;
}

/**
 * Une feature accorde-t-elle une amelioration de caracteristique (V2-G1) ?
 * SRD 2024 : une cle par classe (`${classKey}-ability-score-improvement`,
 * import verifie). SRD 2014 : la deduplication de `scripts/ingest-srd.ts`
 * fusionne le texte identique de 10 classes sur 12 sous la cle partagee
 * `ability-score-improvement` (detectee ici) ; les ASI supplementaires du
 * Guerrier/Roublard (texte propre a leur classe) atterrissent sous une cle
 * sans marqueur (`ability-score-improvement-2`/`-3`, artefact d'ordre
 * d'insertion) — non detectables sans corriger l'import ET reimporter les
 * donnees, trou de donnees documente et accepte (V2-G1), pas dans le
 * perimetre de cette fonction.
 */
export function isAbilityScoreImprovementGrant(featureKey: string, classKey: string): boolean {
  return featureKey === "ability-score-improvement" || featureKey.startsWith(`${classKey}-ability-score-improvement`);
}

/** Niveaux ou cette classe accorde une amelioration de caracteristique (V2-G1) — jamais une liste codee en dur, toujours lue dans les donnees de progression importees. */
export function extractAsiGrantedLevels(rows: readonly ProgressionRow[], classKey: string): number[] {
  const levels: number[] = [];
  for (const row of rows) {
    const grantsAsi = (row.features ?? []).some((f) => isAbilityScoreImprovementGrant(f.feature, classKey));
    if (grantsAsi) levels.push(row.level);
  }
  return levels;
}

export interface SkillChoice {
  count: number;
  options: string[];
}

/** Choix de competences offerts par une classe (§B2), pour la liste des "choix restants" — pas encore les competences retenues. */
/**
 * Index d'option -> cle de competence. Les classes prefixent (« skill-athletics ») ;
 * les traits d'espece 2024 donnent l'index nu (« perception », V3.1-4) — accepte
 * seulement s'il nomme une vraie competence, pour ne jamais prendre un
 * instrument ou un outil (« lute ») pour une competence.
 */
function skillKeyFromOptionIndex(index: string): string | null {
  const prefixed = skillKeyFromIndex(index);
  if (prefixed) return prefixed;
  const bare = index.replace(/-/g, "_");
  return (SKILLS as readonly string[]).includes(bare) ? bare : null;
}

export function extractSkillChoices(fields: ParsedFields): SkillChoice[] {
  // Une classe porte une LISTE de choix ; un trait d'espece (V3.1-4) un objet unique.
  const raw = fields.proficiency_choices;
  const choices = Array.isArray(raw) ? raw : raw && typeof raw === "object" ? [raw] : [];

  const result: SkillChoice[] = [];
  for (const c of choices as {
    choose?: number;
    type?: string;
    from?: { option_set_type?: string; options?: { item?: { index?: string } }[] };
  }[]) {
    if (c.type !== "proficiencies" || c.from?.option_set_type !== "options_array") continue;
    const options = (c.from.options ?? [])
      .map((o) => (o.item?.index ? skillKeyFromOptionIndex(o.item.index) : null))
      .filter((s): s is string => s !== null);
    if (options.length > 0 && typeof c.choose === "number") {
      result.push({ count: c.choose, options });
    }
  }
  return result;
}

/** Competences retenues (§B2, `character.choices`) traduites en modificateurs de maitrise (couche 3). */
export function mapChosenSkillModifiers(skillKeys: readonly string[], source: string, label: string): Modifier[] {
  return skillKeys.map((skill) => ({ target: `skill.${skill}`, op: "proficiency", layer: 3, source, label }));
}

/** Competences accordees par un historique (couche 4). `starting_proficiencies` (SRD 2014) ou `proficiencies` (SRD 2024). */
export function mapBackgroundModifiers(fields: ParsedFields, source: string, label: string): Modifier[] {
  const raw = fields.starting_proficiencies ?? fields.proficiencies;
  if (!Array.isArray(raw)) return [];

  const modifiers: Modifier[] = [];
  for (const p of raw as { index?: string }[]) {
    const skill = p.index ? skillKeyFromIndex(p.index) : null;
    if (skill) modifiers.push({ target: `skill.${skill}`, op: "proficiency", layer: 4, source, label });
  }
  return modifiers;
}

/**
 * Don accorde directement par un historique (V1-C8) — verifie present sur
 * les 4 historiques du SRD 2024 importes (`Backgrounds.*.feat.index`,
 * toujours une entree unique, jamais un choix). Absent du SRD 2014 (aucun
 * champ equivalent) : un historique 2014 retourne toujours `null` ici, pas
 * une erreur — la seule voie 2014 pour un don (echanger une amelioration de
 * caracteristique contre un don) est un texte libre sans champ structure,
 * hors perimetre de ce ticket (voir docs/BACKLOG_V1.md V1-C8).
 */
export function extractBackgroundFeat(fields: ParsedFields): string | null {
  const feat = fields.feat as { index?: string } | undefined;
  return typeof feat?.index === "string" ? feat.index : null;
}

/**
 * Les trois caracteristiques liees a un historique SRD (V2-G7, bonus
 * +2/+1 ou +1/+1/+1 — PHB 2024 p.15), lues depuis `fields.ability_scores`
 * (meme forme que `feat` : liste de `{index, name}`, verifie contre
 * `Backgrounds.soldier.ability_scores` de `data/srd/srd-2024.json`).
 * Jamais plus ou moins de trois entrees valides : un tableau incomplet
 * (ex. donnee SRD 2014 sans ce champ) retombe sur un tableau vide plutot
 * que de deviner, `isValidBackgroundAbilityBonusChoice` refuse alors tout
 * choix (aucune caracteristique permise).
 */
export function extractBackgroundAbilityScores(fields: ParsedFields): Ability[] {
  const raw = fields.ability_scores;
  if (!Array.isArray(raw)) return [];
  const abilities: Ability[] = [];
  for (const entry of raw as { index?: string }[]) {
    if (isAbility(entry?.index)) abilities.push(entry.index);
  }
  return abilities;
}

/**
 * Memes deux faits (competences accordees, don accorde) qu'`extractBackgroundFeat`/
 * `mapBackgroundModifiers` ci-dessus, mais lus depuis le bloc dedie
 * `background` (`zBackgroundBlockData`) plutot que depuis `fields` derive
 * d'un `custom_table` — chemin emprunte par une fiche maison (retour
 * utilisateur, "généralise les modificateurs" suite : un historique cree
 * via `CreateHomebrewBackgroundForm.tsx` n'a jamais de `custom_table`,
 * seulement ce bloc dedie). Deux fonctions distinctes, jamais fusionnees
 * avec les extracteurs SRD ci-dessus : les formes source n'ont rien en
 * commun (index SRD bruts vs `Skill`/`Reference` deja types), les melanger
 * romprait la garantie que chaque extracteur tolere l'absence d'un champ
 * sans deviner.
 */
export function backgroundModifiersFromBlock(data: BackgroundBlockData, source: string, label: string): Modifier[] {
  return data.skill_proficiencies.map((skill) => ({ target: `skill.${skill}`, op: "proficiency", layer: 4, source, label }));
}

export function backgroundFeatKeyFromBlock(data: BackgroundBlockData): string | null {
  return data.feat.kind === "rule" ? data.feat.key : null;
}


/**
 * Les 16 langues standard du SRD (verifie identique contre `data/srd/srd-2014.json`
 * et `srd-2024.json`, categorie `Languages`) — meme statut que `ABILITIES`/`SKILLS`
 * (sheet.ts) : vocabulaire de base fige du systeme, pas une donnee importee.
 * Une variante avec des langues maison est hors perimetre tant qu'aucune UI
 * d'edition de regle n'existe (V1-D2) — importer `Languages` en `ruleset_entries`
 * pour ce seul cas aurait ete une generalisation prematuree (CLAUDE.md, "regle
 * des trois").
 */
export const SRD_LANGUAGES = [
  "common",
  "dwarvish",
  "elvish",
  "giant",
  "gnomish",
  "goblin",
  "halfling",
  "orc",
  "abyssal",
  "celestial",
  "draconic",
  "deep-speech",
  "infernal",
  "primordial",
  "sylvan",
  "undercommon",
] as const;
export type LanguageKey = (typeof SRD_LANGUAGES)[number];

export interface LanguageChoice {
  count: number;
}

/**
 * Choix de langues offert par un historique (V1-C7), ex. Acolyte : 2 parmi
 * toutes. Contrairement a `extractSkillChoices`, `language_options` ne porte
 * jamais de liste fixee dans l'entree elle-meme (`from.option_set_type` vaut
 * `"resource_list"`, pas `"options_array"`) — seul le nombre est lu ici,
 * l'appelant fournit `SRD_LANGUAGES` comme options.
 */
export function extractLanguageChoice(fields: ParsedFields): LanguageChoice | null {
  const raw = fields.language_options as { choose?: number; type?: string } | undefined;
  if (!raw || raw.type !== "languages" || typeof raw.choose !== "number") return null;
  return { count: raw.choose };
}

/** V3.1-155 : les catégories d'armure du SRD (la fiche en déduit si le personnage porte une armure, un bouclier). */
export type ArmorCategory = "Light" | "Medium" | "Heavy" | "Shield";

export interface ArmorData {
  category: ArmorCategory;
  base: number;
  dexBonus: boolean;
  /** V4-93 : la Force minimale (vitesse réduite de 3 m en dessous). */
  strengthMinimum?: number;
  /** V4-93 : le désavantage en Discrétion. */
  stealthDisadvantage?: boolean;
}

/**
 * SRD 2014 : `armor_category` (chaine "Light"/"Medium"/"Heavy"/"Shield").
 * SRD 2024 : ce champ disparait, remplace par `equipment_categories` (noms
 * "Light Armor"/"Medium Armor"/"Heavy Armor"/"Shields") — meme repli que
 * `isRanged` dans `parseWeaponData`. Verifie contre les deux fichiers
 * (`data/srd/srd-2014.json` et `srd-2024.json`, ex. Chain Shirt).
 */
function resolveArmorCategory(fields: ParsedFields): ArmorCategory | null {
  const direct = fields.armor_category;
  if (direct === "Light" || direct === "Medium" || direct === "Heavy" || direct === "Shield") return direct;

  const categories = fields.equipment_categories;
  if (Array.isArray(categories)) {
    const names = (categories as { name?: string }[])
      .map((c) => c.name)
      .filter((n): n is string => typeof n === "string");
    if (names.some((n) => /light armor/i.test(n))) return "Light";
    if (names.some((n) => /medium armor/i.test(n))) return "Medium";
    if (names.some((n) => /heavy armor/i.test(n))) return "Heavy";
    if (names.some((n) => /shield/i.test(n))) return "Shield";
  }
  return null;
}

/** `null` si l'entree n'a pas de donnees d'armure exploitables (ex. une arme, ou un objet en ligne sans reference de regle). */
export function parseArmorData(fields: ParsedFields): ArmorData | null {
  const armorClass = fields.armor_class as { base?: number; dex_bonus?: boolean } | undefined;
  if (!armorClass || typeof armorClass.base !== "number") return null;
  const category = resolveArmorCategory(fields);
  if (!category) return null;
  const force = typeof fields.str_minimum === "number" && fields.str_minimum > 0 ? fields.str_minimum : undefined;
  return {
    category,
    base: armorClass.base,
    dexBonus: armorClass.dex_bonus === true,
    ...(force !== undefined ? { strengthMinimum: force } : {}),
    ...(fields.stealth_disadvantage === true ? { stealthDisadvantage: true } : {}),
  };
}

/**
 * Modificateur de CA d'une armure equipee (couche 6). Le bouclier s'ajoute
 * (jamais de Dex) ; l'armure lourde ecrase la base a une valeur fixe ; la
 * legere ajoute le modificateur de Dex complet ; la moyenne le plafonne a
 * +2 — regles standard, aucune formule ne peut l'exprimer plus simplement.
 */
export function armorAcModifier(armor: ArmorData, dexMod: number, source: string, label: string): Modifier {
  if (armor.category === "Shield") {
    return { target: "ac", op: "add", value: armor.base, layer: 6, source, label };
  }
  if (!armor.dexBonus) {
    return { target: "ac", op: "set", value: armor.base, layer: 6, source, label };
  }
  const cap = armor.category === "Medium" ? 2 : Infinity;
  return { target: "ac", op: "set", value: armor.base + Math.min(dexMod, cap), layer: 6, source, label };
}

export interface WeaponData {
  damageDice: string;
  damageType: string | null;
  /** Degats a deux mains si la propriete `versatile` est presente, `null` sinon. */
  versatileDamageDice: string | null;
  /** Cles `index` des proprietes (`finesse`, `light`, `versatile`, `two-handed`, `thrown`, `ammunition`, `heavy`, `reach`, `loading`, `monk`, `special`). */
  properties: string[];
  isRanged: boolean;
  /** Cle `index` de la botte d'arme (SRD 2024 uniquement — `WEAPON_MASTERY_LABELS_FR`), `null` sous 2014 ou une arme sans botte renseignee. */
  masteryKey: string | null;
  /** V4-172 : arme courante ou de guerre (les armes de Moine en dépendent) ; absent : inconnu (une attaque de bête, une ancienne donnée). */
  category?: "simple" | "martial";
  /** V4-93 : la portée d'une arme à distance ou de lancer, en pieds (normale, longue) ; absente : une arme de corps à corps sans Lancer. */
  range?: { normalFt: number; longFt: number | null };
}

/**
 * V3.1-169 (ADR 0077) — les propriétés d'une arme telles que les lisent
 * `when.wielding` et les étiquettes `property:` : ses propriétés, plus
 * `ranged` pour une arme à distance, et `melee-two-handed` pour une arme de
 * corps à corps tenue à deux mains.
 */
export function weaponRollProperties(weapon: Pick<WeaponData, "properties" | "isRanged">, grip: { twoHanded?: boolean } = {}): string[] {
  // V4-146 : « melee » pour une arme de corps à corps (Châtiment divin, Frappes radiantes : « une arme de corps à corps »).
  const out = weapon.isRanged ? [...weapon.properties, "ranged"] : [...weapon.properties, "melee"];
  // ADR 0119 — « tenue à deux mains » (Armes à deux mains) : une arme de
  // corps à corps Deux mains, ou Polyvalente quand on la prend à deux mains.
  const deuxMains = weapon.properties.includes("two-handed") || (grip.twoHanded === true && weapon.properties.includes("versatile"));
  if (!weapon.isRanged && deuxMains) out.push("melee-two-handed");
  // V4-93 : arme lourde, selon qu'elle frappe au corps à corps ou à distance (la fiche y pose le désavantage sous 13).
  out.push(...proprietesDeJetLourdes(weapon));
  return out;
}

/**
 * `null` si l'entree n'a pas de donnees d'arme exploitables (ex. une
 * armure). Contrairement a l'armure, aucun bloc `weapon` dedie n'est jamais
 * ecrit a l'import (`scripts/ingest-srd.ts` n'a pas de `weaponBlocks()`) :
 * tout vit dans `custom_table`, exactement comme pour l'armure.
 */
export function parseWeaponData(fields: ParsedFields): WeaponData | null {
  const damage = fields.damage as { damage_dice?: string; damage_type?: { index?: string } } | undefined;
  if (!damage || typeof damage.damage_dice !== "string") return null;

  const twoHandedDamage = fields.two_handed_damage as { damage_dice?: string } | undefined;

  const propertiesRaw = fields.properties;
  const properties = Array.isArray(propertiesRaw)
    ? (propertiesRaw as { index?: string }[]).map((p) => p.index).filter((s): s is string => typeof s === "string")
    : [];

  // SRD 2014 : `weapon_range` ("Melee"/"Ranged"). SRD 2024 : ce champ
  // disparait, remplace par `equipment_categories` (ex. "Ranged Weapons").
  const isRanged =
    fields.weapon_range === "Ranged" ||
    (Array.isArray(fields.equipment_categories) &&
      (fields.equipment_categories as { name?: string }[]).some(
        (c) => typeof c.name === "string" && /ranged/i.test(c.name)
      ));

  const masteryRaw = fields.mastery as { index?: string } | undefined;
  // V4-172 : courante ou de guerre, d'après les catégories du SRD (`simple-weapons`, `martial-weapons`).
  const categories = Array.isArray(fields.equipment_categories) ? (fields.equipment_categories as { index?: string }[]).map((c) => c.index) : [];
  const category = categories.includes("simple-weapons") ? "simple" : categories.includes("martial-weapons") ? "martial" : undefined;

  // V4-93 : la portée de lancer prime sur l'allonge (même règle que l'import, `weaponBlock`).
  const throwRange = fields.throw_range as { normal?: number; long?: number } | undefined;
  const shotRange = fields.range as { normal?: number; long?: number } | undefined;
  const rangeSource = typeof throwRange?.normal === "number" ? throwRange : isRanged ? shotRange : undefined;
  const range = typeof rangeSource?.normal === "number" ? { normalFt: rangeSource.normal, longFt: typeof rangeSource.long === "number" ? rangeSource.long : null } : undefined;

  return {
    damageDice: damage.damage_dice,
    damageType: typeof damage.damage_type?.index === "string" ? damage.damage_type.index : null,
    versatileDamageDice: typeof twoHandedDamage?.damage_dice === "string" ? twoHandedDamage.damage_dice : null,
    properties,
    isRanged,
    masteryKey: typeof masteryRaw?.index === "string" ? masteryRaw.index : null,
    ...(category ? { category } : {}),
    ...(range ? { range } : {}),
  };
}

/**
 * Poids en livres d'un objet d'equipement (arme, armure, ou objet
 * quelconque) — champ `weight` partage par toutes les entrees `Equipment`
 * du SRD, identique en forme entre 2014 et 2024 (verifie contre les deux
 * fichiers). `null` si absent (contenu maison sans poids renseigne), jamais
 * une erreur.
 */
export function parseItemWeight(fields: ParsedFields): number | null {
  return typeof fields.weight === "number" ? fields.weight : null;
}

export interface ItemCost {
  quantity: number;
  unit: string;
}

/**
 * Cout d'un objet d'equipement — champ `cost: {quantity, unit}` partage par
 * toutes les entrees `Equipment` du SRD, identique en forme entre 2014 et
 * 2024 (verifie contre les deux fichiers, ex. dague : `{"quantity": 2,
 * "unit": "gp"}`). `null` si absent ou incomplet, jamais une erreur.
 *
 * La categorie `Poisons` (V1-D7, decouverte en ecrivant leur lore) porte
 * `cost` comme un simple nombre plutot que `{quantity, unit}` — verifie
 * contre les deux editions, toujours implicitement en po (le texte SRD
 * francais l'affiche systematiquement ainsi, ex. « Sang d'assassin (150
 * po) »). Repli explicite sur `"gp"` plutot qu'un champ invente.
 */
export function parseItemCost(fields: ParsedFields): ItemCost | null {
  if (typeof fields.cost === "number") return { quantity: fields.cost, unit: "gp" };
  const cost = fields.cost as { quantity?: unknown; unit?: unknown } | undefined;
  if (!cost || typeof cost.quantity !== "number" || typeof cost.unit !== "string") return null;
  return { quantity: cost.quantity, unit: cost.unit };
}

/**
 * Meme resultat que `parseWeaponData`/`parseArmorData`/`parseItemWeight`/
 * `parseItemCost`, mais depuis les blocs dedies `weapon`/`armor`
 * (V1-D1/V1-D2) plutot que depuis `custom_table` — necessaire pour toute
 * entree qui n'a jamais eu de `custom_table` d'origine SRD a cote (V1-D4,
 * une fiche maison creee via `ruleset_overrides` n'en ecrit aucun). Chaque
 * entree officielle en porte encore un aujourd'hui (l'import ecrit les deux
 * en parallele), mais la resolution de surcharge ne doit pas en dependre.
 *
 * `stripReferencePrefix` retire le prefixe anti-collision ("weapon-property-",
 * "weapon-mastery-", V1-C12) qu'aucune des deux formes n'avait avant :
 * `parseWeaponData` lit directement `index` depuis le JSON SRD brut
 * ("finesse"), jamais prefixe.
 */
function stripReferencePrefix(key: string): string {
  return key.replace(/^weapon-(property|mastery)-/, "");
}

export function weaponDataFromBlock(data: WeaponBlockData): WeaponData {
  return {
    damageDice: formatFormulaNode(data.damage.dice),
    damageType: data.damage.type ?? null,
    versatileDamageDice: data.versatile_damage ? formatFormulaNode(data.versatile_damage) : null,
    properties: data.properties.map((p) => stripReferencePrefix(p.key)),
    isRanged: data.is_ranged,
    masteryKey: data.mastery ? stripReferencePrefix(data.mastery.key) : null,
    ...(data.category === "simple" || data.category === "martial" ? { category: data.category } : {}),
    ...(rangeDuBloc(data.range, data.is_ranged, data.properties.some((p) => stripReferencePrefix(p.key) === "thrown"))),
  };
}

/** V4-93 : la portée du bloc en pieds (une fiche maison en mètres est convertie) ; l'allonge d'une arme de corps à corps n'en est pas une. */
function rangeDuBloc(range: WeaponBlockData["range"], isRanged: boolean, thrown: boolean): { range?: WeaponData["range"] } {
  if (!range || (!isRanged && !thrown)) return {};
  const pieds = (q: { value: number; unit: string }) => (/^m/i.test(q.unit) ? Math.round(q.value / 0.3) : q.value);
  return { range: { normalFt: pieds(range.normal), longFt: range.long ? pieds(range.long) : null } };
}

// `armorAcModifier` compare `category` aux libelles anglais capitalises que
// produisait `resolveArmorCategory` depuis le JSON SRD brut ("Shield",
// "Medium"...) — le bloc dedie porte la meme information en minuscules
// (`zArmorBlockData.category`), simple table de correspondance plutot que
// de changer la comparaison des deux cotes.
const ARMOR_CATEGORY_LABELS: Record<ArmorBlockData["category"], ArmorCategory> = {
  light: "Light",
  medium: "Medium",
  heavy: "Heavy",
  shield: "Shield",
};

export function armorDataFromBlock(data: ArmorBlockData): ArmorData {
  return {
    category: ARMOR_CATEGORY_LABELS[data.category],
    base: data.base_ac,
    dexBonus: data.dex_bonus,
    ...(data.strength_minimum !== undefined && data.strength_minimum > 0 ? { strengthMinimum: data.strength_minimum } : {}),
    ...(data.stealth_disadvantage === true ? { stealthDisadvantage: true } : {}),
  };
}

export function weightFromQuantity(quantity: Quantity | undefined): number | null {
  return quantity ? quantity.value : null;
}

export function costFromQuantity(quantity: Quantity | undefined): ItemCost | null {
  return quantity ? { quantity: quantity.value, unit: quantity.unit } : null;
}

/**
 * V3.1-53 — Un objet vendu par lot (SRD : 20 flèches pour 1 po et 1 lb,
 * `bundle_size` du bloc `item_properties`) : l'inventaire compte des UNITÉS
 * (« 20 × Flèches »), donc la charge et le remboursement lisent le poids et le
 * prix d'une unité. Sans lot, la valeur est rendue telle quelle.
 */
export function perUnitWeight(weight: number | null, bundleSize: number | undefined): number | null {
  if (weight === null || !bundleSize || bundleSize <= 1) return weight;
  return weight / bundleSize;
}

export function perUnitCost(cost: ItemCost | null, bundleSize: number | undefined): ItemCost | null {
  if (cost === null || !bundleSize || bundleSize <= 1) return cost;
  return { quantity: cost.quantity / bundleSize, unit: cost.unit };
}

export interface ProficiencyEntry {
  key: string;
  name: string;
}

/**
 * Maitrises d'armure/arme/outil accordees par une classe ou un historique
 * (onglet Traits, V1-C6) — exclut les competences (`skill-*`, deja
 * couvertes par `mapBackgroundModifiers`/`mapChosenSkillModifiers`) et les
 * jets de sauvegarde (`saving-throw-*`, deja couverts par `mapClassCore`).
 * Meme champ que `mapBackgroundModifiers` (`proficiencies` ou
 * `starting_proficiencies` selon l'edition), verifie melanger ces trois
 * natures d'entree dans le meme tableau (ex. `Classes.fighter.proficiencies`
 * du SRD 2014).
 */
export function mapProficiencies(fields: ParsedFields): ProficiencyEntry[] {
  const raw = fields.proficiencies ?? fields.starting_proficiencies;
  if (!Array.isArray(raw)) return [];
  return (raw as { index?: string; name?: string }[])
    .filter((p): p is { index: string; name?: string } => typeof p.index === "string")
    .filter((p) => !p.index.startsWith("skill-") && !p.index.startsWith("saving-throw-"))
    .map((p) => ({ key: p.index, name: p.name ?? p.index }));
}

export interface LanguageEntry {
  key: string;
  name: string;
}

/** Langues fixes accordees par une espece (onglet Traits, V1-C6) — champ `languages`, verifie identique en forme entre 2014 et 2024. Ne couvre pas les langues au choix d'un historique (`language_options`, structure de choix, pas une liste — hors perimetre). */
export function extractLanguages(fields: ParsedFields): LanguageEntry[] {
  const raw = fields.languages;
  if (!Array.isArray(raw)) return [];
  return (raw as { index?: string; name?: string }[])
    .filter((l): l is { index: string; name?: string } => typeof l.index === "string")
    .map((l) => ({ key: l.index, name: l.name ?? l.index }));
}

/**
 * Blocs de regle d'un monstre (`stat_block`/`traits`/`actions`/
 * `legendary_actions`, meme lecture que `getParticipantCharacteristics`,
 * src/server/services/combats.ts) vers le bloc de FICHE `statblock`
 * (src/core/schemas/blocks/statblock.ts) — reutilise une creature deja
 * balancee du bestiaire pour un PNJ genere plutot que d'en inventer une
 * (retour utilisateur, generateur de PNJ).
 *
 * V4-60 (ADR 0160) : la fiche allégée est une vue de la fiche de créature
 * standard. Chaque entrée garde son `id` et ses briques (`play`, l'`usage`
 * d'un trait) : le tour de PNJ les joue sans relire le texte, dans la langue
 * de la fiche. Une réaction (`play.cost`) va dans la liste des réactions ;
 * les vitesses typées deviennent la phrase de la vue.
 */
export function statblockFromMonsterBlocks(params: {
  statBlock: StatBlockBlockData;
  traits?: TraitsBlockData;
  actions?: ActionsBlockData;
  legendaryActions?: LegendaryActionsBlockData;
}): StatblockBlockData {
  const { statBlock, traits, actions, legendaryActions } = params;
  const entree = (a: ActionEntry) => ({ name: a.name, text: a.description, ...(a.id ? { id: a.id } : {}), ...(a.play ? { play: a.play } : {}) });
  const toutes = actions?.actions ?? [];
  return {
    __v: 1,
    size: statBlock.size,
    creature_type: statBlock.creature_type,
    alignment: statBlock.alignment,
    ac: { value: statBlock.armor_class },
    hp: { value: statBlock.hit_points, hit_dice: statBlock.hit_dice },
    speed: vitessesEnPhrase(vitessesDe(statBlock.speed)),
    abilities: statBlock.abilities,
    saving_throws: statBlock.saving_throws
      ? (Object.fromEntries(statBlock.saving_throws.map((s) => [s.ability, s.bonus])) as Partial<Record<Ability, number>>)
      : undefined,
    skills: statBlock.skills ? Object.fromEntries(statBlock.skills.map((s) => [s.name, s.bonus])) : undefined,
    senses: statBlock.senses ? Object.entries(statBlock.senses).map(([k, v]) => `${k} ${v}`).join(", ") : undefined,
    languages: statBlock.languages,
    challenge_rating: statBlock.challenge_rating !== undefined ? String(statBlock.challenge_rating) : undefined,
    traits: (traits?.traits ?? []).map((t) => ({ name: t.name, text: t.description, ...(t.id ? { id: t.id } : {}), ...(t.usage ? { usage: t.usage } : {}) })),
    actions: toutes.filter((a) => a.play?.cost !== "reaction").map(entree),
    reactions: toutes.filter((a) => a.play?.cost === "reaction").map(entree),
    legendary_actions: (legendaryActions?.actions ?? []).map(entree),
  };
}

type AbilityMinimum = { ability: Ability; min: number };

function abilityMinimum(raw: unknown): AbilityMinimum | null {
  const r = raw as { ability_score?: { index?: unknown }; minimum_score?: unknown } | undefined;
  const ability = r?.ability_score?.index;
  const min = r?.minimum_score;
  return isAbility(ability) && typeof min === "number" ? { ability, min } : null;
}

/**
 * V3.1-115 (ADR 0046) — prérequis de multiclassage d'une classe, lus du SRD
 * (`multi_classing`) : `prerequisites` exige toutes ses conditions,
 * `prerequisite_options` une parmi plusieurs (Guerrier : FOR 13 ou DEX 13).
 * `undefined` si le SRD n'en déclare aucun.
 */
export function mapMulticlassPrerequisites(fields: ParsedFields): { all?: AbilityMinimum[]; any?: AbilityMinimum[] } | undefined {
  const mc = fields.multi_classing as { prerequisites?: unknown[]; prerequisite_options?: { from?: { options?: unknown[] } } } | undefined;
  const all = (mc?.prerequisites ?? []).map(abilityMinimum).filter((c): c is AbilityMinimum => c !== null);
  const any = (mc?.prerequisite_options?.from?.options ?? []).map(abilityMinimum).filter((c): c is AbilityMinimum => c !== null);
  if (all.length === 0 && any.length === 0) return undefined;
  return { ...(all.length > 0 ? { all } : {}), ...(any.length > 0 ? { any } : {}) };
}

/**
 * L'ordre complet d'une classe, lu dans une ligne du tableau « Standard Array
 * by Class » (SRD 5.2.1) : de la plus haute valeur à la plus basse. Une ligne
 * qui n'est pas une permutation des valeurs standard est une faute de saisie :
 * on la refuse plutôt que d'en tirer un ordre faux.
 */
const STANDARD_ARRAY = [15, 14, 13, 12, 10, 8];
const ABILITY_ORDER: readonly Ability[] = ["str", "dex", "con", "int", "wis", "cha"];

export function orderFromStandardArray(row: Partial<Record<Ability, number>>): Ability[] {
  const values = ABILITY_ORDER.map((a) => row[a]);
  const sorted = [...values].sort((a, b) => (b ?? 0) - (a ?? 0));
  if (sorted.some((v, i) => v !== STANDARD_ARRAY[i])) {
    throw new Error(`Ligne de valeurs standard invalide : ${JSON.stringify(row)}`);
  }
  return [...ABILITY_ORDER].sort((a, b) => (row[b] ?? 0) - (row[a] ?? 0));
}

/** V3.1-115 — les caractéristiques à privilégier : la caractéristique principale de la classe (SRD 2024, `primary_ability`). */
export function mapSuggestedAbilities(fields: ParsedFields): Ability[] | undefined {
  const scores = (fields.primary_ability as { ability_scores?: { index?: unknown }[] } | undefined)?.ability_scores ?? [];
  const abilities = scores.map((s) => s.index).filter(isAbility);
  return abilities.length > 0 ? abilities : undefined;
}


/** V3.2-117 — le nom de la variable que l'import met à la place du « MOD » du SRD : le modificateur de la caractéristique d'incantation. */
export const SPELL_MOD_REF = "spell_mod";

/**
 * V3.2-117 — les soins d'un sort du SRD (`heal_at_slot_level`), que l'import
 * ignorait : Soins et Mot de guérison n'avaient aucune formule et se jouaient
 * « laissés au récit ». Le « MOD » de la donnée source devient une variable
 * (`{spell_mod}`), que le lancer remplit avec le modificateur d'incantation.
 * Des points de vie temporaires (Simulacre de vie) ou un maximum augmenté
 * (Aide) ne sont pas des soins : rien, plutôt qu'un soin faux.
 */
export function srdHealing(entry: { level?: unknown; desc?: unknown; heal_at_slot_level?: unknown }): { baseText: string; table: Record<string, string> } | null {
  const raw = entry.heal_at_slot_level;
  if (raw === null || typeof raw !== "object") return null;
  const desc = (Array.isArray(entry.desc) ? entry.desc.join(" ") : String(entry.desc ?? "")).toLowerCase();
  if (/temporary hit points|hit point maximum/.test(desc)) return null;
  const table: Record<string, string> = {};
  for (const [level, text] of Object.entries(raw)) {
    if (typeof text === "string") table[level] = text.replace(/\bMOD\b/g, `{${SPELL_MOD_REF}}`);
  }
  const baseText = table[String(entry.level ?? 0)];
  return baseText ? { baseText, table } : null;
}
