import "server-only";
import { spellMeta } from "@/src/core/rules/spellForm";
import { corpsDEspece } from "@/src/core/rules/corpsDEspece";
import { classeDepuisSesBlocs, type ClasseDuMoteur } from "@/src/core/rules/classeDuMoteur";
import { FEAT_CATEGORIES, type FeatBlockData, type Prerequisite } from "@/src/core/schemas/rule-blocks/featBlocks";
import { chargerArtefacts, type ArtefactsEquipables } from "@/src/server/services/artefacts";
import { zCharacterRulesBlockData, type CharacterRules, type MulticlassPrerequisites } from "@/src/core/schemas/rule-blocks/characterRules";
import {
  parseBlockData,
  zClassBasicsBlockData,
  zSpellcastingProgressionBlockData,
  zForcedSaveFailuresBlockData,
  zModifiersBlockData,
  zPrerequisitesBlockData,
  zGrantedSpellsBlockData,
  zSubclassFeaturesBlockData,
  zSubclassSpellcastingBlockData,
  zSpeciesTraitsBlockData,
  zBackgroundBlockData,
  type ForcedSaveFailuresBlockData,
  type SpeciesTraitsBlockData,
  type SubclassFeaturesBlockData,
} from "@/src/core/schemas/rule-blocks/blocks";
import { upgradeBlockData } from "@/src/core/schemas/rule-blocks/blockVersions";
import { classSpellcastingWithSubclass, subclassSpellcasting } from "@/src/core/rules/subclassSpellcasting";
import type { ClassSpellcasting } from "@/src/core/rules/sheet";
import { belongsToAnotherSubclass, grantedFeatureSpells, mergeProgressions, subclassChoiceKey, subclassFeatureRefsUpTo, subclassProgression } from "@/src/core/rules/subclass";
import { zChoicesBlockData, type ChoiceGrant, type ChoicesBlockData, type GrantedSpellData } from "@/src/core/schemas/rule-blocks/choices";
import { resolveChoices, simpleGrantChoices, type ChoiceSource, type FeatChoiceData, type ResolvedChoices, type SpellMeta } from "@/src/core/rules/choices";
import { DEFAULT_CURRENCY_SYSTEM } from "@/src/core/rules/currency";
import { readCurrencySystem } from "@/src/server/services/currencySystem";
import { getWorldDefaultRulesetId } from "@/src/server/repos/worlds";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { asiFeatSources, withImplicitAsiFeat } from "@/src/core/rules/abilityScoreImprovement";
import {
  ABILITIES,
  layerForFeatureSource,
  resolveDeclaredModifiers,
  type Ability,
  type DeclaredModifier,
  type ResolvedClass,
  type ResolvedFeature,
  type ResolvedRuleset,
} from "@/src/core/rules/sheet";
import {
  armorDataFromBlock,
  backgroundFeatKeyFromBlock,
  backgroundModifiersFromBlock,
  costFromQuantity,
  extractAsiGrantedLevels,
  extractBackgroundAbilityScores,
  extractBackgroundFeat,
  extractFeatureKeysUpToLevel,
  extractLanguageChoice,
  extractLanguages,
  extractSkillChoices,
  extractSlotsByLevel,
  mapBackgroundModifiers,
  mapClassCore,
  mapClassSpellcastingAbility,
  mapProficiencies,
  mapSpeciesModifiers,
  parseArmorData,
  parseCustomTableFields,
  parseItemCost,
  parseItemWeight,
  perUnitCost,
  perUnitWeight,
  parseWeaponData,
  weaponDataFromBlock,
  weightFromQuantity,
  type ArmorData,
  type CustomTableRow,
  type ItemCost,
  type ProgressionRow,
  type WeaponData,
  progressionColumns,
} from "@/src/core/rules/srdMapping";
import { LE_COMMUN, type LangueDuJeu, type LanguageKey } from "@/src/core/rules/languesDesRegles";
import { lecteurDeCompetences, sourceDeTechnique, techniquesAtteintes, type TechniqueAtteinte } from "@/src/core/rules/competences";
import { techniqueEnAptitudes } from "@/src/core/rules/techniques";
import { donsPortes, lectureSousDons, type DonPorte } from "@/src/core/rules/dons";
import { jeuDeNaissance } from "@/src/server/services/competencesDuRuleset";
import { languesDuRuleset } from "@/src/server/services/languesDuRuleset";
import { zActivationBlockData, zRuleResourcesBlockData, type ActivationBlockData, type RuleResource } from "@/src/core/schemas/rule-blocks/playable";
import { zRollOptionsBlockData, type RollOption } from "@/src/core/schemas/rule-blocks/rollOptions";
import { zItemPropertiesBlockData } from "@/src/core/schemas/rule-blocks";
import { estConsommable } from "@/src/core/rules/objetQuiLance";
import type { ArmorBlockData, BackgroundBlockData, ItemPropertiesBlockData, WeaponBlockData } from "@/src/core/schemas/rule-blocks";
import type { AttunementBy, ItemReceives } from "@/src/core/schemas/rule-blocks/blocks";
import {
  listFeatKeysByCategory,
  listBlocksForRulesetEntries,
  listEntryTranslationsWithBlocks,
  listRulesetEntries,
  listRulesetEntriesByKeys,
  listRulesetEntryChipsByKeys,
  listTranslationsForEntries,
} from "@/src/server/repos/rules";
import { entryNameFrom, resolveEntryBlocksInRuleset, resolveEntryBlocksInRulesetBatch, walkRulesetChain, type ResolvedEntryBlocks } from "./rules";
import { LANGUAGE_LABELS_FR, WEAPON_ARMOR_PROFICIENCY_LABELS_FR } from "@/src/i18n/fr";
import {
  backgroundAbilityBonusModifiers,
  isValidBackgroundAbilityBonusChoice,
  parseBackgroundAbilityBonusChoice,
} from "@/src/core/rules/backgroundAbilityBonus";

type TypedClient = SupabaseClient<Database>;

export interface CreationSelection {
  species?: string;
  background?: string;
  /** V3.1-117 : `subclass`, clé de la sous-classe choisie. */
  classes: { key: string; level: number; subclass?: string }[];
  /** `character.choices` (V2-G7) — seul `"background.ability_bonus"` est lu ici aujourd'hui ; les autres cles (ASI, competences restantes) restent resolues ailleurs (`characterActions.ts`/`useCharacterSheetContext.ts`), jamais dupliquees ici. */
  choices?: Record<string, unknown>;
  /** V5-22 : les heures de pratique, d'où viennent les techniques d'une entité sans classe. */
  heures?: Readonly<Record<string, number>>;
  /** V5-25 : les dons et les tares de cette entité ; ceux de son espèce s'y ajoutent ici. */
  dons?: readonly DonPorte[];
}

export interface RemainingChoice {
  /** Cle qualifiee par classe (ex. "fighter.skills"), meme convention que `character.choices` (§B2). */
  id: string;
  label: string;
  count: number;
  options: string[];
  /** Distingue le rendu cote client (V1-C7) : la liste de competences est fixe et deja affichee par ailleurs, la liste de langues ne l'est pas — deux listes de cases a cocher differentes, pas une seule generique. */
  kind: "skill" | "language" | "weapon_mastery";
  /** V3.1-49 : l'étape de création qui fait naître ce choix (« character » : les langues du personnage, sous Identité). */
  origin: "species" | "class" | "background" | "character";
}

/**
 * Nombre d'armes maitrisees et restriction "corps a corps seulement",
 * lus UNIFORMEMENT dans `class_progression` pour les cinq classes
 * concernees (colonnes `class_specific_weapon_mastery`/
 * `class_specific_weapon_mastery_melee_only`) — Barbare/Guerrier ont le
 * nombre nativement du SRD (il augmente avec le niveau) et le Barbare seul
 * porte la restriction corps-a-corps (son texte de feature "Weapon Mastery"
 * la restreint specifiquement, alors qu'il reste maitre des armes a
 * distance en general) ; Paladin/Rodeur/Roublard n'ont jamais le nombre
 * nativement (leur texte de feature ne tabule aucune progression, toujours
 * "deux"). Les deux trous sont desormais injectes a l'import
 * (`scripts/ingest-srd.ts`, `classProgressionBlock`) plutot que codes en
 * dur ici — un seul chemin de lecture pour les cinq classes, aucun
 * special-case par classe cote serveur.
 */
function weaponMasteryCount(progressionRows: ProgressionRow[], level: number): number {
  const row = progressionRows.find((r) => r.level === level);
  const value = row?.class_specific_weapon_mastery;
  return typeof value === "number" ? value : 0;
}

function weaponMasteryMeleeOnly(progressionRows: ProgressionRow[], level: number): boolean {
  const row = progressionRows.find((r) => r.level === level);
  return row?.class_specific_weapon_mastery_melee_only === true;
}

/**
 * Armes eligibles a la maitrise pour une classe, a partir de ses VRAIES
 * maitrises d'armes (`mapProficiencies`, jamais une liste recopiee a la
 * main). "simple-weapons"/"martial-weapons" couvrent une categorie entiere ;
 * une maitrise nommee (ex. "longswords", Roublard) desingularise vers la cle
 * de la fiche d'arme correspondante ("longsword") — les noms d'armes du SRD
 * ne portent jamais d'exception de pluriel irreguliere, verifie contre les
 * six cas reels (Roublard).
 */
function weaponMasteryOptions(
  proficiencyKeys: string[],
  pool: Map<string, { category: "simple" | "martial"; isRanged: boolean }>,
  meleeOnly: boolean
): string[] {
  const categories = new Set<"simple" | "martial">();
  const specific = new Set<string>();
  for (const key of proficiencyKeys) {
    if (key === "simple-weapons") categories.add("simple");
    else if (key === "martial-weapons") categories.add("martial");
    else {
      const singular = key.replace(/s$/, "");
      if (pool.has(singular)) specific.add(singular);
    }
  }
  const options: string[] = [];
  for (const [key, data] of pool) {
    if (meleeOnly && data.isRanged) continue;
    if (categories.has(data.category) || specific.has(key)) options.push(key);
  }
  return options;
}

/**
 * Toutes les armes de la chaine de ruleset avec leur categorie/portee (une
 * seule fois par assemblage, jamais par classe) — memes principes que
 * `fetchEntriesBatch` (surcharge la plus proche gagne), mais un SCAN complet
 * du type "weapon" plutot qu'un lot de cles precises : necessaire ici, la
 * liste des armes eligibles n'est jamais connue a l'avance.
 */
async function fetchWeaponPool(
  supabase: TypedClient,
  rulesetId: string
): Promise<Map<string, { category: "simple" | "martial"; isRanged: boolean }>> {
  const chain = await walkRulesetChain(supabase, rulesetId);
  const result = new Map<string, { category: "simple" | "martial"; isRanged: boolean }>();
  for (const link of chain) {
    const entries = await listRulesetEntries(supabase, link.rulesetId, { entryTypes: ["weapon"] });
    const weaponEntries = entries.filter((e) => !result.has(e.entry_key));
    if (weaponEntries.length === 0) continue;
    const blockRows = await listBlocksForRulesetEntries(supabase, weaponEntries.map((e) => e.id));
    const dataByEntryId = new Map(blockRows.filter((r) => r.block_type === "weapon").map((r) => [r.entry_id, r.data as WeaponBlockData]));
    for (const e of weaponEntries) {
      const data = dataByEntryId.get(e.id);
      if (data) result.set(e.entry_key, { category: data.category, isRanged: data.is_ranged });
    }
  }
  return result;
}

/** Maitrise ou langue accordee, avec sa source pour affichage (onglet Traits, V1-C6) — pas de lien de regle dedie, voir docs/BACKLOG_V1.md V1-C6 (le SRD ne porte aucun texte descriptif pour ces deux categories). */
export interface TraitGrant {
  key: string;
  name: string;
  source: string;
}

export interface AssembledRuleset {
  ruleset: ResolvedRuleset;
  remainingChoices: RemainingChoice[];
  proficiencies: TraitGrant[];
  languages: TraitGrant[];
  /** V4-420 : toutes les langues du jeu de règles, pour les offrir et les nommer. */
  gameLanguages: LangueDuJeu[];
  /** Niveaux ou chaque classe accorde une amelioration de caracteristique (V2-G1, montee de niveau accompagnee) — jamais code en dur, lu dans `progressionRows` (`extractAsiGrantedLevels`). */
  asiGrantedLevels: Record<string, number[]>;
  /** Les trois caracteristiques de l'historique choisi (V2-G7, bonus +2/+1) — `null` si aucun historique choisi ou si sa fiche n'en porte aucune (ex. historique SRD 2014). Les DEUX chemins de lecture du bloc historique (SRD `fields`/fiche dediee) l'alimentent, meme source que le don accorde/les competences juste au-dessus. */
  backgroundAbilityScores: Ability[] | null;
  /** V3.1-116 (ADR 0046) : les fiches du personnage qui portent des choix (bloc `choices`), à résoudre avec ses réponses par `resolveChoices`. */
  choiceSources: ChoiceSource[];
  /** Réponses imposées par une fiche à un choix d'une autre (Acolyte → liste du clerc). */
  choicePresets: Record<string, string[]>;
  /** Les dons qu'un choix `feat` de ces fiches peut désigner. Vide s'il n'y en a aucun. */
  featCatalog: Record<string, FeatChoiceData>;
}

interface BatchEntry {
  name: string;
  fields: Record<string, unknown>;
  /** V4-55 : niveau, listes et école d'un sort, lus dans `spell_casting` (fiche officielle, personnelle ou maison). */
  spell?: { level: number; classes: string[]; school: string; castingAction?: boolean; ritual?: boolean } | null;
  progressionRows: ProgressionRow[];
  /**
   * Le bloc `background` : V4-58, la seule forme lue d'un historique (SRD, personnel ou maison) ;
   * `custom_table` n'est plus lu que pour un historique qui n'a pas ce bloc (SRD 2014).
   */
  backgroundBlock?: BackgroundBlockData;
  /** Cles des fiches de traits d'une espece (bloc `species_traits`, V3.1-4) — vide pour toute autre fiche. */
  traitKeys: string[];
  /** V4-58 : le bloc `species_traits` lu (taille, vitesse) ; absent s'il manque ou ne se valide pas. */
  speciesTraits?: SpeciesTraitsBlockData;
  /** Modificateurs declares par la fiche (bloc `modifiers`). Lus pour les traits d'espece (V3.1-121, Ténacité naine) ; vide si la fiche n'en porte pas. */
  modifiers: DeclaredModifier[];
  /** V3.1-115 : prérequis de multiclassage et caractéristiques suggérées (bloc `class_basics`) — absents pour toute autre fiche. */
  multiclassPrerequisites?: MulticlassPrerequisites;
  suggestedAbilities?: Ability[];
  /** V4-63, PR 7 : ce que le moteur tire des blocs d'une classe (`class_basics`, `spellcasting_progression`) ; absent : repli sur les données d'origine. */
  classeDuMoteur?: ClasseDuMoteur;
  /** V3.1-113 : magie de pacte et poids dans la table du multiclassé (bloc `class_basics`). */
  spellcastingKind?: "slots" | "pact";
  casterWeight?: { fraction: "full" | "half" | "third"; rounding: "up" | "down" };
  /** V3.1-206 : l'incantation qu'une sous-classe donne à sa classe (bloc `subclass_spellcasting`). */
  subclassSpellcasting?: ClassSpellcasting;
  /** V3.1-116 : le bloc `choices` de la fiche, s'il en porte un. */
  choices?: ChoicesBlockData;
  /** V4-58 : les sorts accordés d'office par la fiche elle-même (fiche de lignage), lus dans `granted_spells`. */
  grantedSpells?: GrantedSpellData[];
  /** V4-57 (ADR 0155) : les renvois d'une fiche de sous-classe vers ses aptitudes, et ses colonnes propres (bloc `subclass_features` v2). */
  subclassFeatures?: SubclassFeaturesBlockData;
  /** V3.1-163 : ce qu'un trait d'espèce déclare de jouable (Chance du halfelin), pour en faire une aptitude de la fiche. */
  activation?: ActivationBlockData;
  resources?: RuleResource[];
  /** V4-211 : les options au jet (bloc `roll_options`). */
  rollOptions?: RollOption[];
  /** V4-56 : l'identité d'un don (bloc `feat`) et ses prérequis (bloc `prerequisites`, relu en v2). */
  feat?: FeatBlockData;
  prerequisites?: Prerequisite[];
}

/** V4-56 : un bloc d'identité de don, relu à sa version courante et validé ; illisible, il est écarté et journalisé. */
function featIdentity(
  feat: { data: unknown; schema_version?: number } | undefined,
  prerequisites: { data: unknown; schema_version?: number } | undefined
): Pick<BatchEntry, "feat" | "prerequisites"> {
  const out: Pick<BatchEntry, "feat" | "prerequisites"> = {};
  if (feat) {
    const r = parseBlockData("feat", feat.data, feat.schema_version ?? 1);
    if (r.ok) out.feat = r.data as FeatBlockData;
    else console.error("Bloc feat illisible, ignoré", r.reason);
  }
  if (prerequisites) {
    const r = parseBlockData("prerequisites", prerequisites.data, prerequisites.schema_version ?? 1);
    if (r.ok) out.prerequisites = (r.data as { all: Prerequisite[] }).all;
    else console.error("Bloc prerequisites illisible, ignoré", r.reason);
  }
  return out;
}

/** V3.1-207 : bloc `forced_save_failures`, validé. Mal formé : aucune règle, mais journalisé. */
function declaredForcedSaveFailures(data: unknown): ForcedSaveFailuresBlockData["failures"] {
  if (data === undefined || data === null) return [];
  const parsed = zForcedSaveFailuresBlockData.safeParse(data);
  if (!parsed.success) {
    console.error("Bloc forced_save_failures mal forme, ignore", parsed.error.issues);
    return [];
  }
  return parsed.data.failures;
}

/** V3.1-206 : bloc `subclass_spellcasting`, validé. Mal formé : ignoré mais journalisé. */
function parseSubclassSpellcasting(data: unknown): Pick<BatchEntry, "subclassSpellcasting"> {
  if (data === undefined || data === null) return {};
  const parsed = zSubclassSpellcastingBlockData.safeParse(data);
  if (!parsed.success) {
    console.error("Bloc subclass_spellcasting mal forme, ignore", parsed.error.issues);
    return {};
  }
  return { subclassSpellcasting: subclassSpellcasting(parsed.data) };
}

/**
 * Bloc `subclass_features`, relu en version 2 (V4-57) puis validé. La forme 1
 * se relit avec le bloc brut de la fiche (`siblings`, la clé de la
 * sous-classe). Illisible : ignoré mais journalisé.
 */
function parseSubclassFeatures(data: unknown, schemaVersion = 1, siblings: ReadonlyMap<string, unknown> = new Map()): SubclassFeaturesBlockData | undefined {
  if (data === undefined || data === null) return undefined;
  const relu = upgradeBlockData("subclass_features", schemaVersion, data, undefined, siblings);
  if (!relu.ok) {
    console.error("Bloc subclass_features illisible, ignore", relu.reason);
    return undefined;
  }
  const parsed = zSubclassFeaturesBlockData.safeParse(relu.data);
  if (!parsed.success) {
    console.error("Bloc subclass_features mal forme, ignore", parsed.error.issues);
    return undefined;
  }
  return parsed.data;
}

/** La classe qui accorde une fiche, d'après sa source (`class:<clé>`) ; aucune pour un don, un trait ou un historique. */
function featureClassKeyOf(source: string): string | undefined {
  return source.startsWith("class:") ? source.slice("class:".length) : undefined;
}

/** Bloc `choices`, validé. Mal formé : ignoré mais journalisé, comme `declaredModifiers`. */
function parseChoicesBlock(data: unknown): ChoicesBlockData | undefined {
  if (data === undefined || data === null) return undefined;
  const parsed = zChoicesBlockData.safeParse(data);
  if (!parsed.success) {
    console.error("Bloc choices mal forme, ignore", parsed.error.issues);
    return undefined;
  }
  return parsed.data;
}

/**
 * Prérequis de multiclassage et caractéristiques suggérées du bloc
 * `class_basics` (V3.1-115). Tolère une donnée absente ; une donnée mal
 * formée est ignorée mais journalisée (un prérequis perdu en silence
 * laisserait entrer dans une classe sans le dire).
 */
function classBasicsExtras(data: unknown): Pick<BatchEntry, "multiclassPrerequisites" | "suggestedAbilities" | "spellcastingKind" | "casterWeight"> {
  if (data === undefined || data === null) return {};
  const parsed = zClassBasicsBlockData
    .pick({ multiclass_prerequisites: true, suggested_abilities: true, spellcasting_kind: true, caster_weight: true })
    .safeParse(data);
  if (!parsed.success) {
    console.error("Bloc class_basics : prérequis de multiclassage mal formés, ignorés", parsed.error.issues);
    return {};
  }
  return {
    ...(parsed.data.multiclass_prerequisites ? { multiclassPrerequisites: parsed.data.multiclass_prerequisites } : {}),
    ...(parsed.data.suggested_abilities ? { suggestedAbilities: parsed.data.suggested_abilities } : {}),
    ...(parsed.data.spellcasting_kind ? { spellcastingKind: parsed.data.spellcasting_kind } : {}),
    ...(parsed.data.caster_weight ? { casterWeight: parsed.data.caster_weight } : {}),
  };
}

/** V4-63, PR 7 : une classe lue dans ses blocs ; un `class_basics` mal formé laisse le repli sur les données d'origine (journalisé). */
function classeDesBlocs(basics: unknown, incantation: unknown): Pick<BatchEntry, "classeDuMoteur"> {
  if (basics === undefined || basics === null) return {};
  const lu = zClassBasicsBlockData.safeParse(basics);
  if (!lu.success) {
    console.error("Bloc class_basics mal formé : la classe se lit dans ses données d'origine", lu.error.issues);
    return {};
  }
  const inc = zSpellcastingProgressionBlockData.pick({ ability: true }).safeParse(incantation);
  return { classeDuMoteur: classeDepuisSesBlocs(lu.data, inc.success ? inc.data : undefined) };
}

/** Modificateurs du bloc `modifiers`, valides par son schema. Absent : aucun. Mal forme : aucun, mais journalise (un effet ignore en silence fausserait la fiche sans qu'on sache pourquoi). */
function declaredModifiers(data: unknown): DeclaredModifier[] {
  if (data === undefined || data === null) return [];
  const parsed = zModifiersBlockData.safeParse(data);
  if (!parsed.success) {
    console.error("Bloc modifiers mal forme, ignore", parsed.error.issues);
    return [];
  }
  return parsed.data.modifiers;
}

/** V3.1-129 (ADR 0060 §1) : ressources du bloc de règle `resources`. Absent : aucune. Mal formé : aucune, mais journalisé, comme `modifiers`. */
function declaredResources(data: unknown): RuleResource[] {
  if (data === undefined || data === null) return [];
  const parsed = zRuleResourcesBlockData.safeParse(data);
  if (!parsed.success) {
    console.error("Bloc resources mal forme, ignore", parsed.error.issues);
    return [];
  }
  return parsed.data.resources;
}

/** V4-211 (brique A14) : le bloc de règle `roll_options`. Absent : aucune. Mal formé : aucune, mais journalisé. */
function declaredRollOptions(data: unknown): RollOption[] {
  if (data === undefined || data === null) return [];
  const parsed = zRollOptionsBlockData.safeParse(data);
  if (!parsed.success) {
    console.error("Bloc roll_options mal forme, ignore", parsed.error.issues);
    return [];
  }
  return parsed.data.options;
}

/** V3.1-131 : le bloc de règle `activation`. Absent : `undefined`. Mal formé : `undefined`, mais journalisé. */
function declaredActivation(data: unknown): ActivationBlockData | undefined {
  if (data === undefined || data === null) return undefined;
  const parsed = zActivationBlockData.safeParse(data);
  if (!parsed.success) {
    console.error("Bloc activation mal forme, ignore", parsed.error.issues);
    return undefined;
  }
  return parsed.data;
}

/** V4-58 : le bloc `species_traits` validé ; une donnée d'une autre forme est ignorée (les traits restent lus par `speciesTraitKeys`). */
function grantedSpellsData(data: unknown): GrantedSpellData[] | undefined {
  if (data === undefined || data === null) return undefined;
  const parsed = zGrantedSpellsBlockData.safeParse(data);
  return parsed.success ? parsed.data.spells : undefined;
}

function backgroundData(data: unknown): BackgroundBlockData | undefined {
  if (data === undefined || data === null) return undefined;
  const parsed = zBackgroundBlockData.safeParse(data);
  return parsed.success ? parsed.data : undefined;
}

function speciesTraitsData(data: unknown): SpeciesTraitsBlockData | undefined {
  if (data === undefined || data === null) return undefined;
  const parsed = zSpeciesTraitsBlockData.safeParse(data);
  return parsed.success ? parsed.data : undefined;
}

/** Cles de regle du bloc `species_traits` ; tolere une donnee absente ou d'une autre forme. */
function speciesTraitKeys(data: unknown): string[] {
  const traits = (data as { traits?: unknown } | undefined)?.traits;
  if (!Array.isArray(traits)) return [];
  return traits
    .map((t) => (t as { kind?: unknown; key?: unknown }).kind === "rule" ? (t as { key?: unknown }).key : null)
    .filter((k): k is string => typeof k === "string" && k !== "");
}

/**
 * `fetchEntryFields`+`resolveEntryName` fusionnes puis batches pour un LOT
 * de cles (V2-G1 suite, retour utilisateur : "lenteur generale" persistante
 * meme apres le premier correctif N+1 de l'assistant) — mesure : assembler
 * un personnage a une seule classe prenait ~1.3s, chaque espece/historique/
 * classe/sort refaisant sa PROPRE remontee de chaine de rulesets (2-4
 * allers-retours chacune), jamais partagee entre elles ni avec les autres.
 *
 * Repli override-aware pour les cles introuvables via cette premiere passe
 * (retour utilisateur, "regarde le bug de creation de personnage" : un
 * historique maison, cree via `CreateHomebrewBackgroundForm.tsx`, n'existe
 * QUE dans `ruleset_overrides` — jamais de ligne `ruleset_entries`, donc
 * jamais trouve par `listRulesetEntriesByKeys` ci-dessous). L'hypothese
 * "l'espece/l'historique/la classe/le sort choisi par un joueur n'est
 * jamais une fiche maison" documentee ici avant etait vraie a l'ecriture de
 * cette fonction, plus depuis l'outil de creation d'historique — meme
 * moteur de repli (`resolveEntryBlocksInRuleset`) que `fetchEquipmentBlocks`
 * plus bas, deja override-aware pour ce meme besoin cote objets. Seul le
 * bloc dedie `background` est lu ici (jamais de `custom_table` sur une
 * fiche maison) : `species_traits` reste hors perimetre tant qu'aucun outil
 * de creation d'espece maison n'existe.
 */
async function fetchEntriesBatch(
  supabase: TypedClient,
  rulesetId: string,
  keys: string[],
  locale: Locale
): Promise<Map<string, BatchEntry>> {
  const result = new Map<string, BatchEntry>();
  const remaining = new Set(keys.filter((k) => k.trim() !== ""));
  if (remaining.size === 0) return result;

  const chain = await walkRulesetChain(supabase, rulesetId);

  for (const link of chain) {
    if (remaining.size === 0) break;
    const entries = await listRulesetEntriesByKeys(supabase, link.rulesetId, [...remaining]);
    if (entries.length === 0) continue;

    const entryIds = entries.map((e) => e.id);
    const [blockRows, translations] = await Promise.all([
      listBlocksForRulesetEntries(supabase, entryIds),
      locale !== "en" ? listEntryTranslationsWithBlocks(supabase, entryIds, locale) : Promise.resolve([]),
    ]);

    const translationByEntryId = new Map(translations.map((t) => [t.entry_id, t]));
    const blocksByEntryId = new Map<string, typeof blockRows>();
    for (const row of blockRows) {
      const list = blocksByEntryId.get(row.entry_id) ?? [];
      list.push(row);
      blocksByEntryId.set(row.entry_id, list);
    }

    for (const entry of entries) {
      const translation = translationByEntryId.get(entry.id);
      const overrideBlocks = (translation?.blocks ?? {}) as Record<string, unknown>;
      const rows = blocksByEntryId.get(entry.id) ?? [];
      const customTableRow = rows.find((r) => r.block_type === "custom_table");
      const progressionRow = rows.find((r) => r.block_type === "class_progression");
      const speciesTraitsRow = rows.find((r) => r.block_type === "species_traits");
      const modifiersRow = rows.find((r) => r.block_type === "modifiers");
      const classBasicsRow = rows.find((r) => r.block_type === "class_basics");
      const choicesRow = rows.find((r) => r.block_type === "choices");
      const subclassFeaturesRow = rows.find((r) => r.block_type === "subclass_features");
      const subclassSpellcastingRow = rows.find((r) => r.block_type === "subclass_spellcasting");
      const activationRow = rows.find((r) => r.block_type === "activation");
      const resourcesRow = rows.find((r) => r.block_type === "resources");

      const customTableData = (overrideBlocks.custom_table ?? customTableRow?.data) as { rows: CustomTableRow[] } | undefined;
      const progressionData = (overrideBlocks.class_progression ?? progressionRow?.data) as
        | { rows: ProgressionRow[] }
        | undefined;

      const spellCastingRow = rows.find((r) => r.block_type === "spell_casting");
      result.set(entry.entry_key, {
        name: translation?.name ?? entryNameFrom(entry),
        fields: customTableData ? parseCustomTableFields(customTableData.rows) : {},
        spell: spellCastingRow
          ? spellMeta(new Map<string, unknown>([["spell_casting", overrideBlocks.spell_casting ?? spellCastingRow.data], ["custom_table", customTableRow?.data]]))
          : null,
        progressionRows: progressionData?.rows ?? [],
        traitKeys: speciesTraitKeys(overrideBlocks.species_traits ?? speciesTraitsRow?.data),
        speciesTraits: speciesTraitsData(overrideBlocks.species_traits ?? speciesTraitsRow?.data),
        backgroundBlock: backgroundData(overrideBlocks.background ?? rows.find((r) => r.block_type === "background")?.data),
        modifiers: declaredModifiers(overrideBlocks.modifiers ?? modifiersRow?.data),
        ...classBasicsExtras(overrideBlocks.class_basics ?? classBasicsRow?.data),
        // Le bloc de base, jamais sa traduction : les maîtrises s'y écrivent par leur nom anglais, d'où vient leur clé.
        ...classeDesBlocs(classBasicsRow?.data, rows.find((r) => r.block_type === "spellcasting_progression")?.data),
        choices: parseChoicesBlock(choicesRow?.data),
        grantedSpells: grantedSpellsData(rows.find((r) => r.block_type === "granted_spells")?.data),
        subclassFeatures: parseSubclassFeatures(
          subclassFeaturesRow?.data,
          subclassFeaturesRow?.schema_version ?? 1,
          new Map(rows.map((r) => [r.block_type, r.data] as const))
        ),
        ...parseSubclassSpellcasting(subclassSpellcastingRow?.data),
        activation: declaredActivation(overrideBlocks.activation ?? activationRow?.data),
        resources: declaredResources(overrideBlocks.resources ?? resourcesRow?.data),
        rollOptions: declaredRollOptions(overrideBlocks.roll_options ?? rows.find((r) => r.block_type === "roll_options")?.data),
        ...featIdentity(rows.find((r) => r.block_type === "feat"), rows.find((r) => r.block_type === "prerequisites")),
      });
      remaining.delete(entry.entry_key);
    }
  }

  if (remaining.size > 0) {
    const fallbackResults = await Promise.all(
      [...remaining].map(async (key) => [key, await resolveEntryBlocksInRuleset(supabase, rulesetId, key)] as const)
    );
    for (const [key, resolved] of fallbackResults) {
      if (!resolved || !resolved.name) continue;
      result.set(key, {
        name: resolved.name,
        fields: {},
        spell: spellMeta(resolved.blocksByType),
        // V4-63, PR 7 : une classe maison (écrite dans la variante seule) a sa table comme une classe du SRD.
        progressionRows: ((resolved.blocksByType.get("class_progression") as { rows?: ProgressionRow[] } | undefined)?.rows ?? []).filter(
          (r): r is ProgressionRow => typeof r?.level === "number"
        ),
        backgroundBlock: backgroundData(resolved.blocksByType.get("background")),
        traitKeys: speciesTraitKeys(resolved.blocksByType.get("species_traits")),
        speciesTraits: speciesTraitsData(resolved.blocksByType.get("species_traits")),
        modifiers: declaredModifiers(resolved.blocksByType.get("modifiers")),
        ...classBasicsExtras(resolved.blocksByType.get("class_basics")),
        ...classeDesBlocs(resolved.blocksByType.get("class_basics"), resolved.blocksByType.get("spellcasting_progression")),
        choices: parseChoicesBlock(resolved.blocksByType.get("choices")),
        grantedSpells: grantedSpellsData(resolved.blocksByType.get("granted_spells")),
        subclassFeatures: parseSubclassFeatures(resolved.blocksByType.get("subclass_features"), 2),
        ...parseSubclassSpellcasting(resolved.blocksByType.get("subclass_spellcasting")),
        activation: declaredActivation(resolved.blocksByType.get("activation")),
        resources: declaredResources(resolved.blocksByType.get("resources")),
        rollOptions: declaredRollOptions(resolved.blocksByType.get("roll_options")),
        ...featIdentity(
          resolved.blocksByType.has("feat") ? { data: resolved.blocksByType.get("feat"), schema_version: 1 } : undefined,
          // La résolution a déjà relu les blocs à leur version courante.
          resolved.blocksByType.has("prerequisites") ? { data: resolved.blocksByType.get("prerequisites"), schema_version: 2 } : undefined
        ),
      });
      remaining.delete(key);
    }
  }

  return result;
}

/**
 * V3.1-62 (docs/CABLAGE.md, C4) : les NOMS seuls d'un lot de fiches (espece,
 * classes...), lus exactement comme `assembleResolvedRuleset` les lit
 * (`fetchEntriesBatch` : chaine de rulesets, traduction, fiche maison en
 * repli) — sans le reste de l'assemblage (catalogue d'armes, traits,
 * aptitudes, choix). L'accueil du monde appelait l'assemblage complet par PJ
 * pour afficher « Humain — Guerrier 1 ». Une cle introuvable est absente.
 */
export async function resolveEntryNames(
  supabase: TypedClient,
  rulesetId: string,
  keys: string[],
  locale: Locale
): Promise<Map<string, string>> {
  const batch = await fetchEntriesBatch(supabase, rulesetId, keys, locale);
  return new Map([...batch.entries()].map(([key, entry]) => [key, entry.name]));
}

/** Noms d'affichage d'un lot de cles (fiche + traduction), en deux allers-retours qui s'enchainent forcement : la traduction a besoin des identifiants. */
async function fetchChipsWithNames(
  supabase: TypedClient,
  rulesetId: string,
  keys: string[],
  locale: Locale
): Promise<{ chips: Awaited<ReturnType<typeof listRulesetEntryChipsByKeys>>; nameByChipEntryId: Map<string, string> }> {
  // V3.1-199 : toute la chaîne, la plus proche l'emporte — une variante (« DnD 2024 ») n'a presque pas
  // d'entrées à elle : sans cela, ses aptitudes héritées perdaient sous-classe, prérequis et nom traduit.
  const chips: Awaited<ReturnType<typeof listRulesetEntryChipsByKeys>> = [];
  let manquantes = keys;
  for (const link of await walkRulesetChain(supabase, rulesetId)) {
    if (manquantes.length === 0) break;
    const lues = await listRulesetEntryChipsByKeys(supabase, link.rulesetId, manquantes);
    chips.push(...lues);
    const trouvees = new Set(lues.map((c) => c.entry_key));
    manquantes = manquantes.filter((k) => !trouvees.has(k));
  }
  const nameByChipEntryId = new Map<string, string>();
  if (locale !== "en" && chips.length > 0) {
    const translations = await listTranslationsForEntries(supabase, chips.map((c) => c.id), locale);
    for (const t of translations) nameByChipEntryId.set(t.entry_id, t.name);
  }
  return { chips, nameByChipEntryId };
}

/** Clé de la fiche des règles de personnage d'un ruleset (V3.1-115, `scripts/ingest-srd.ts`). */
export const CHARACTER_RULES_ENTRY_KEY = "character-rules";

/**
 * Les règles de personnage du ruleset (V3.1-115, ADR 0046), surcharges de la
 * chaîne comprises. `null` si le ruleset n'en a pas, ou si elles sont mal
 * formées (journalisé) : la fiche le signale alors, sans valeur inventée.
 */
export async function readCharacterRules(supabase: TypedClient, rulesetId: string): Promise<CharacterRules | null> {
  const resolved = await resolveEntryBlocksInRuleset(supabase, rulesetId, CHARACTER_RULES_ENTRY_KEY);
  const data = resolved?.blocksByType.get("character_rules");
  if (data === undefined) return null;
  const parsed = zCharacterRulesBlockData.safeParse(data);
  if (!parsed.success) {
    console.error("Règles de personnage mal formées, ignorées", rulesetId, parsed.error.issues);
    return null;
  }
  return parsed.data;
}

/** Les règles de personnage du ruleset par défaut d'un monde (V3.1-115). `null` : monde sans ruleset, ou ruleset sans règles. */
export async function readWorldCharacterRules(supabase: TypedClient, worldId: string): Promise<CharacterRules | null> {
  const rulesetId = await getWorldDefaultRulesetId(supabase, worldId);
  if (!rulesetId) return null;
  return readCharacterRules(supabase, rulesetId);
}

/** Catégories de don qu'exigent des choix `feat`, sous-choix d'options compris. Un choix sans catégorie accepte tout don : `null`. */
function featCategoriesOf(grants: readonly ChoiceGrant[], into: Set<string | null>): Set<string | null> {
  for (const grant of grants) {
    if (grant.from.kind === "feat") into.add(grant.from.category ?? null);
    if (grant.from.kind === "option") for (const o of grant.from.options) featCategoriesOf(o.grants ?? [], into);
  }
  return into;
}

/** Les catégories de don du SRD (`source_raw.type`). */

/**
 * V3.1-116 : les dons d'une ou plusieurs catégories, avec leurs choix et
 * leurs modificateurs, pour qu'un choix `feat` (Polyvalent) se résolve sans
 * nouvel aller-retour. Chargé seulement quand un tel choix existe : deux
 * vagues de requêtes (clés par catégorie sur la chaîne, puis le lot).
 */
async function fetchFeatCatalog(
  supabase: TypedClient,
  rulesetId: string,
  categories: Set<string | null>,
  locale: Locale
): Promise<Record<string, FeatChoiceData>> {
  const wanted = categories.has(null) ? [...FEAT_CATEGORIES] : [...categories].filter((c): c is string => c !== null);
  const chain = await walkRulesetChain(supabase, rulesetId);
  const lists = await Promise.all(
    chain.flatMap((link) => wanted.map(async (category) => ({ category, keys: await listFeatKeysByCategory(supabase, link.rulesetId, category) })))
  );
  const categoryByKey = new Map<string, string>();
  for (const { category, keys } of lists) for (const key of keys) if (!categoryByKey.has(key)) categoryByKey.set(key, category);
  if (categoryByKey.size === 0) return {};
  const batch = await fetchEntriesBatch(supabase, rulesetId, [...categoryByKey.keys()], locale);
  const catalog: Record<string, FeatChoiceData> = {};
  for (const [key, entry] of batch) {
    catalog[key] = {
      key,
      label: entry.name,
      category: entry.feat?.category ?? categoryByKey.get(key),
      grants: entry.choices?.grants ?? [],
      modifiers: entry.modifiers,
      // V4-56 : ce que la création de personnage vérifie avant d'accepter le don.
      ...(entry.prerequisites ? { prerequisites: entry.prerequisites } : {}),
      ...(entry.feat?.repeatable ? { repeatable: entry.feat.repeatable } : {}),
      // V4-133 : ce que le don joue, déjà lu avec ses blocs (aucune requête de plus).
      ...(entry.activation ? { activation: entry.activation } : {}),
      ...(entry.resources && entry.resources.length > 0 ? { resources: entry.resources } : {}),
      ...(entry.rollOptions && entry.rollOptions.length > 0 ? { rollOptions: entry.rollOptions } : {}),
      // V4-136 : les sorts qu'il accorde (Armure d'ombres : armure du mage à volonté).
      ...(entry.grantedSpells && entry.grantedSpells.length > 0 ? { spells: entry.grantedSpells } : {}),
    };
  }
  // V4-136 : un don qui en accorde un autre (Enseignement des Premiers-Nés : un don d'origine) : une vague de plus,
  // seulement pour les catégories qu'on n'a pas encore.
  const suivantes = new Set([...featCategoriesOf(Object.values(catalog).flatMap((f) => f.grants), new Set())].filter((c) => !categories.has(c)));
  if (suivantes.size > 0) return { ...(await fetchFeatCatalog(supabase, rulesetId, suivantes, locale)), ...catalog };
  return catalog;
}

/**
 * Les choix du personnage résolus avec SES réponses, là où ils font foi
 * (moteur, montée de niveau). Deux passes : la première dit quels choix sont
 * des sorts et ce qui y est répondu, la seconde valide ces sorts (niveau,
 * liste) d'après leurs fiches — un lot de quelques clés, seulement s'il y en a.
 */
export async function resolveCharacterChoices(
  supabase: TypedClient,
  rulesetId: string,
  assembled: Pick<AssembledRuleset, "choiceSources" | "choicePresets" | "featCatalog">,
  choices: Record<string, unknown>,
  characterLevel: number,
  classLevels: Record<string, number> = {},
  /** V3.1-49 : les autres aptitudes du personnage, pour valider une expertise (voir `ResolveChoicesInput`). */
  otherFeatures?: readonly ResolvedFeature[],
  /** V4-129 : le grimoire du personnage, pour un choix de sort `spellbook` (Maîtrise des sorts). */
  spellbook?: readonly string[]
): Promise<ResolvedChoices> {
  const input = {
    sources: assembled.choiceSources,
    // V3.1-118 : un personnage d'avant, avec son +2 déjà posé, a choisi le don d'amélioration.
    choices: withImplicitAsiFeat(choices),
    presets: assembled.choicePresets,
    characterLevel,
    classLevels,
    feats: assembled.featCatalog,
    ...(otherFeatures ? { otherFeatures } : {}),
    ...(spellbook && spellbook.length > 0 ? { spellbook } : {}),
  };
  const firstPass = resolveChoices(input);
  // Toutes les réponses brutes, pas seulement celles retenues : sans le
  // catalogue, la première passe garde les `count` premières, et un sort
  // valide placé après un sort refusé serait perdu.
  const spellKeys = [
    ...new Set(
      firstPass.open
        .filter((c) => c.from.kind === "spell")
        .flatMap((c) => {
          const raw = choices[c.key];
          return Array.isArray(raw) ? raw.filter((v): v is string => typeof v === "string" && v !== "") : [];
        })
    ),
  ];
  if (spellKeys.length === 0) return firstPass;
  const spells = await readSpellMeta(supabase, rulesetId, spellKeys);
  return resolveChoices({ ...input, spells });
}

/**
 * Niveau, listes et école d'un lot de sorts, d'après leurs fiches. Partagé par
 * la résolution des choix et par les personnages tirés au sort (V3.2-206), qui
 * tirent leurs sorts dans ce catalogue. Un sort sans niveau lisible est omis.
 */
export async function readSpellMeta(supabase: TypedClient, rulesetId: string, spellKeys: string[]): Promise<Record<string, SpellMeta>> {
  const batch = await fetchEntriesBatch(supabase, rulesetId, spellKeys, "en");
  const spells: Record<string, SpellMeta> = {};
  for (const [key, entry] of batch) {
    if (entry.spell) spells[key] = { level: entry.spell.level, lists: entry.spell.classes, school: entry.spell.school, ...(entry.spell.castingAction !== undefined ? { castingAction: entry.spell.castingAction } : {}), ...(entry.spell.ritual !== undefined ? { ritual: entry.spell.ritual } : {}) };
  }
  return spells;
}

/**
 * Assemble un `ResolvedRuleset` (V1-B1) reel a partir des entrees SRD deja
 * importees (V1-A1/A2) — pas de jeu de donnees de demonstration : espece,
 * historique et classes sont lus depuis leurs blocs `custom_table`/
 * `class_progression` deja en base (V1-B4). Les cles de feature accordees
 * par la progression de classe sont incluses pour l'affichage (`features`),
 * meme sans modificateur propre — la plupart n'en ont pas dans ce ticket
 * (seuls espece/historique/choix de competences en produisent).
 */
export async function assembleResolvedRuleset(
  supabase: TypedClient,
  rulesetId: string,
  selection: CreationSelection,
  locale: Locale
): Promise<AssembledRuleset> {
  const features: Record<string, ResolvedFeature> = {};
  const classes: Record<string, ResolvedClass> = {};
  const remainingChoices: RemainingChoice[] = [];
  /** Cles de feature a resoudre en lot (aptitudes de classe + dons accordes, V1-C8), avec leur source pour affichage — Map plutot que Set depuis V1-C8 : toutes n'ont plus la meme source "class" litterale. */
  const extraFeatureKeys = new Map<string, string>();
  /** V4-57 : la sous-classe qui cite une aptitude (ses choix gardent la clé stockée `<sous-classe>.<identifiant>`). */
  const subclassFeatureOwner = new Map<string, string>();
  /** V3.1-199 : la sous-classe choisie, par classe. */
  const subclassByClass = new Map(selection.classes.flatMap((c) => (c.subclass ? [[c.key, c.subclass] as const] : [])));
  const proficiencies: TraitGrant[] = [];
  const languages: TraitGrant[] = [];
  const gameLanguages = await languesDuRuleset(supabase, rulesetId);
  const clesDesLangues = gameLanguages.map((l) => l.key);
  const asiGrantedLevels: Record<string, number[]> = {};
  let backgroundAbilityScores: Ability[] | null = null;
  // V3.1-116 : fiches qui portent des choix, et réponses imposées.
  const choiceSources: ChoiceSource[] = [];
  const choicePresets: Record<string, string[]> = {};
  /** `where` (V3.1-49) : l'étape de création qui fait naître ces choix, et la classe dont le niveau les ouvre. */
  function addChoices(
    key: string,
    label: string,
    layer: ChoiceSource["layer"],
    block: ChoicesBlockData | undefined,
    where: Pick<ChoiceSource, "origin" | "classKey">,
    grantedSpells: readonly GrantedSpellData[] = []
  ) {
    if (!block && grantedSpells.length === 0) return;
    const grants = block?.grants ?? [];
    if (grants.length > 0 || grantedSpells.length > 0) {
      choiceSources.push({ key, label, layer, grants, ...where, ...(grantedSpells.length > 0 ? { grantedSpells } : {}) });
    }
    if (!block) return;
    Object.assign(choicePresets, block.presets ?? {});
  }

  // Avant toute classe (assistant de création), le personnage est traité comme de niveau 1.
  const characterLevel = Math.max(1, selection.classes.reduce((sum, c) => sum + c.level, 0));
  const topKeys = [
    ...(selection.species ? [selection.species] : []),
    ...(selection.background ? [selection.background] : []),
    ...selection.classes.map((c) => c.key),
    ...selection.classes.flatMap((c) => (c.subclass ? [c.subclass] : [])),
  ];
  // V3.1-115 (ADR 0046) : les regles de personnage du ruleset, surcharges de la
  // variante comprises. Lues en parallele du lot : aucune vague de plus.
  const [batch, characterRules, naissance] = await Promise.all([
    fetchEntriesBatch(supabase, rulesetId, topKeys, locale),
    readCharacterRules(supabase, rulesetId),
    jeuDeNaissance(supabase, rulesetId),
  ]);
  const competences = naissance?.competences;
  // Le catalogue d'armes n'est charge que si une classe choisie accorde
  // REELLEMENT une maitrise d'armes DANS CE RULESET — jamais seulement parce
  // que sa cle correspond a l'une des cinq classes concernees (V2-G1,
  // regression detectee par un test d'integration : "fighter" existe aussi
  // sous le SRD 2014, qui n'a pas la maitrise d'armes — sans ce filtre,
  // l'aller-retour se payait quand meme pour un resultat qui finissait
  // toujours ecarte). Le nombre se lit dans les donnees DEJA chargees par
  // `fetchEntriesBatch` (`progressionRows`), donc avant de decider si le
  // catalogue vaut la peine d'etre charge — un seul chemin de lecture pour
  // les cinq classes (`weaponMasteryCount`), plus de liste de cles a part.
  const weaponMasteryCounts = new Map<string, number>();
  for (const cl of selection.classes) {
    const found = batch.get(cl.key);
    if (!found) continue;
    const count = weaponMasteryCount(found.progressionRows, cl.level);
    if (count > 0) weaponMasteryCounts.set(cl.key, count);
  }

  // V3.1-62 (docs/CABLAGE.md, C3) : tout ce qui suit ne depend que de `batch`.
  // Les quatre lectures restantes (catalogue d'armes, traits d'espece, noms
  // des aptitudes et maitrises, blocs des aptitudes) partent donc ENSEMBLE
  // apres les boucles ci-dessous, au lieu de s'attendre l'une l'autre (18
  // vagues mesurees pour un Humain Guerrier). Les choix qui en dependent
  // (maitrise d'armes, traits) sont inseres ensuite a la place exacte
  // qu'ils occupaient : l'ordre des choix restants ne change pas.
  const weaponPoolPromise = weaponMasteryCounts.size > 0 ? fetchWeaponPool(supabase, rulesetId) : Promise.resolve(null);
  const speciesEntry = selection.species ? batch.get(selection.species) : undefined;
  // V4-58 : une fiche de lignage nomme son espèce ; ses traits s'ajoutent à ceux de l'espèce (une requête de plus, pour un lignage seulement).
  const lineageOf = speciesEntry?.speciesTraits?.lineage_of;
  const parentSpeciesKey = lineageOf?.kind === "rule" && lineageOf.key !== selection.species ? lineageOf.key : undefined;
  const parentSpecies = parentSpeciesKey ? (await fetchEntriesBatch(supabase, rulesetId, [parentSpeciesKey], locale)).get(parentSpeciesKey) : undefined;
  const speciesTraitKeysAll = [...new Set([...(parentSpecies?.traitKeys ?? []), ...(speciesEntry?.traitKeys ?? [])])];
  // V5-22 : sans classe, les techniques que ses compétences ont atteintes ; la plus haute d'abord, elle porte la règle.
  const techniques = new Map<string, TechniqueAtteinte[]>();
  // V5-25 : un don est une aptitude de plus. Ceux de l'espèce ne se paient pas, et se lisent sur sa fiche.
  const dons = naissance ? donsPortes(naissance.dons, [...[lineageOf?.key, selection.species].flatMap((cle) => (cle ? (naissance.donsDesEspeces[cle] ?? []) : [])).map((key) => ({ key })), ...(selection.dons ?? [])]) : [];
  for (const { don } of dons) extraFeatureKeys.set(don.key, `gift:${don.key}`);
  if (competences && selection.heures) {
    for (const t of techniquesAtteintes(competences, lecteurDeCompetences(competences, selection.heures, lectureSousDons(dons)))) techniques.set(t.feature, [...(techniques.get(t.feature) ?? []), t].sort((a, b) => b.classLevel - a.classLevel));
    for (const [cle, donnees] of techniques) extraFeatureKeys.set(cle, sourceDeTechnique(donnees[0]!));
  }

  const traitBatchPromise =
    speciesEntry && speciesTraitKeysAll.length > 0 ? fetchEntriesBatch(supabase, rulesetId, speciesTraitKeysAll, locale) : Promise.resolve(null);
  /** Choix de maitrise d'armes en attente du catalogue : leur place dans `remainingChoices` est retenue. */
  const pendingWeaponMastery: { insertAt: number; classKey: string; label: string; classProficiencyKeys: string[]; meleeOnly: boolean; count: number }[] = [];

  if (selection.species) {
    const found = batch.get(selection.species);
    if (found) {
      const label = found.name;
      const key = `species:${selection.species}`;
      // V4-58 : taille et vitesse déclarées par `species_traits` (la vitesse du SRD 2014 vient de `fields`) ;
      // un lignage les prend à son espèce quand il n'en dit rien.
      const parent = parentSpecies;
      const corps = corpsDEspece(
        found.speciesTraits || parent?.speciesTraits
          ? {
              traits: [],
              sizes: found.speciesTraits?.sizes ?? parent?.speciesTraits?.sizes,
              speed: found.speciesTraits?.speed ?? parent?.speciesTraits?.speed,
            }
          : undefined
      );
      const fiches = parent ? [parent, found] : [found];
      features[key] = {
        key,
        label,
        source: key,
        modifiers: [
          ...resolveDeclaredModifiers(corps.modifiers, key, label, 2),
          ...fiches.flatMap((f) => [...mapSpeciesModifiers(f.fields, key, label), ...resolveDeclaredModifiers(f.modifiers, key, label, 2)]),
        ],
      };
      // Les choix de l'espèce, puis ceux du lignage (sa caractéristique d'incantation), et les sorts qu'il accorde par niveau.
      const grants = [...(corps.choices?.grants ?? []), ...fiches.flatMap((f) => f.choices?.grants ?? [])];
      const presets = Object.assign({}, ...fiches.map((f) => f.choices?.presets ?? {})) as Record<string, string[]>;
      addChoices(
        selection.species,
        label,
        2,
        grants.length > 0 || Object.keys(presets).length > 0 ? { grants, ...(Object.keys(presets).length > 0 ? { presets } : {}) } : undefined,
        { origin: "species" },
        fiches.flatMap((f) => f.grantedSpells ?? [])
      );
      for (const f of fiches) {
        proficiencies.push(...mapProficiencies(f.fields).map((p) => ({ ...p, source: label })));
        languages.push(...extractLanguages(f.fields).map((l) => ({ ...l, source: label })));
      }
    }
  }

  if (selection.background) {
    const found = batch.get(selection.background);
    if (found) {
      const label = found.name;
      const key = `background:${selection.background}`;
      addChoices(key, label, 4, found.choices, { origin: "background" });
      // V4-58 : le bloc `background` est la forme unique d'un historique (SRD
      // 2024, personnel, maison), lu par `backgroundModifiersFromBlock` et
      // `backgroundFeatKeyFromBlock`. La maitrise d'outil (texte libre) s'ajoute
      // telle quelle. Les extracteurs de `fields` ne servent plus qu'a un
      // historique sans ce bloc (SRD 2014, langues au choix comprises).
      if (found.backgroundBlock) {
        features[key] = { key, label, source: key, modifiers: backgroundModifiersFromBlock(found.backgroundBlock, key, label) };
        const featKey = backgroundFeatKeyFromBlock(found.backgroundBlock);
        if (featKey) extraFeatureKeys.set(featKey, key);
        if (found.backgroundBlock.tool_proficiency) {
          proficiencies.push({ key: found.backgroundBlock.tool_proficiency, name: found.backgroundBlock.tool_proficiency, source: label });
        }
        // `ability_scores` n'est qu'un `string[]` au niveau du schema (zBackgroundBlockData) —
        // filtre defensif plutot qu'un cast, meme discipline que `extractBackgroundAbilityScores` ci-dessous.
        backgroundAbilityScores = found.backgroundBlock.ability_scores.filter((a): a is Ability => ABILITIES.includes(a as Ability));
      } else {
        features[key] = { key, label, source: key, modifiers: mapBackgroundModifiers(found.fields, key, label) };
        proficiencies.push(...mapProficiencies(found.fields).map((p) => ({ ...p, source: label })));

        const languageChoice = extractLanguageChoice(found.fields);
        if (languageChoice) {
          remainingChoices.push({
            id: `${key}.languages`,
            label: `${label} — langues`,
            count: languageChoice.count,
            options: [...clesDesLangues],
            kind: "language",
            origin: "background",
          });
        }

        const featKey = extractBackgroundFeat(found.fields);
        if (featKey) extraFeatureKeys.set(featKey, key);
        backgroundAbilityScores = extractBackgroundAbilityScores(found.fields);
      }

      // Bonus +2/+1 ou +1/+1/+1 (V2-G7, PHB 2024 p.15) : choix du joueur
      // (`character.choices["background.ability_bonus"]`), jamais devine —
      // un choix absent ou invalide (caracteristique hors des trois de CET
      // historique, total incorrect) ne contribue simplement aucun
      // modificateur, meme philosophie permissive que `buildAsiChoiceFeatures`
      // (characterActions.ts) pour un choix d'ASI malforme : jamais un rejet
      // HTTP a la lecture, l'avantage illegitime n'atteint jamais la fiche
      // calculee.
      const abilityBonusChoice = parseBackgroundAbilityBonusChoice(selection.choices?.["background.ability_bonus"]);
      if (abilityBonusChoice && isValidBackgroundAbilityBonusChoice(abilityBonusChoice, backgroundAbilityScores ?? [])) {
        features[key].modifiers.push(...backgroundAbilityBonusModifiers(abilityBonusChoice, key, label));
      }
    }
  }

  for (const cl of selection.classes) {
    const found = batch.get(cl.key);
    if (!found) continue;

    const label = found.name;
    // V4-63, PR 7 : les blocs de la classe d'abord (une classe maison n'a pas de données d'origine).
    const blocs = found.classeDuMoteur;
    const core = blocs ?? mapClassCore(found.fields);
    const spellAbility = blocs ? blocs.spellAbility : mapClassSpellcastingAbility(found.fields);
    const slotsByLevel = extractSlotsByLevel(found.progressionRows);

    classes[cl.key] = {
      key: cl.key,
      label,
      hitDie: core.hitDie,
      savingThrowProficiencies: core.savingThrowProficiencies,
      spellcasting: spellAbility
        ? {
            ability: spellAbility,
            slotsByLevel,
            ...(found.spellcastingKind ? { kind: found.spellcastingKind } : {}),
            ...(found.casterWeight ? { casterWeight: found.casterWeight } : {}),
          }
        : undefined,
      ...(found.multiclassPrerequisites ? { multiclassPrerequisites: found.multiclassPrerequisites } : {}),
      ...(found.suggestedAbilities ? { suggestedAbilities: found.suggestedAbilities } : {}),
      // V3.1-129 : colonnes chiffrées, pour le maximum des ressources (`column.<clé>`).
      progression: progressionColumns(found.progressionRows),
    };

    const classProficiencies = blocs ? blocs.proficiencies : mapProficiencies(found.fields);
    proficiencies.push(...classProficiencies.map((p) => ({ ...p, source: label })));

    for (const fk of extractFeatureKeysUpToLevel(found.progressionRows, cl.level)) extraFeatureKeys.set(fk, `class:${cl.key}`);

    asiGrantedLevels[cl.key] = extractAsiGrantedLevels(found.progressionRows, cl.key);

    // V3.1-117 : la sous-classe choisie rejoint le lot ; ses aptitudes atteintes
    // (niveau de classe) donnent leurs effets et leurs choix.
    const subclassEntry = cl.subclass ? batch.get(cl.subclass) : undefined;
    // V3.1-206 : une sous-classe qui lance des sorts les prête à une classe qui n'en lance pas.
    const incantation = classSpellcastingWithSubclass(classes[cl.key].spellcasting, subclassEntry?.subclassSpellcasting);
    if (incantation) classes[cl.key] = { ...classes[cl.key], spellcasting: incantation };
    // V4-57 (ADR 0155) : la sous-classe cite ses aptitudes, de vraies fiches lues
    // comme celles de la classe (modificateurs, choix, sorts accordés, briques).
    // Ses colonnes propres rejoignent la progression de la classe (`column.<clé>`).
    if (cl.subclass && subclassEntry?.subclassFeatures) {
      for (const ref of subclassFeatureRefsUpTo(subclassEntry.subclassFeatures, cl.level)) {
        if (!extraFeatureKeys.has(ref.feature)) extraFeatureKeys.set(ref.feature, `class:${cl.key}`);
        subclassFeatureOwner.set(ref.feature, cl.subclass);
      }
      const progression = mergeProgressions(classes[cl.key].progression, subclassProgression(subclassEntry.subclassFeatures));
      if (progression) classes[cl.key] = { ...classes[cl.key], progression };
    }

    for (const choice of blocs?.skillChoices ?? extractSkillChoices(found.fields)) {
      remainingChoices.push({
        id: `${cl.key}.skills`,
        label: `${label} — compétences`,
        count: choice.count,
        options: choice.options,
        kind: "skill",
        origin: "class",
      });
    }

    const weaponMasteryCountForClass = weaponMasteryCounts.get(cl.key);
    if (weaponMasteryCountForClass !== undefined) {
      pendingWeaponMastery.push({
        insertAt: remainingChoices.length,
        classKey: cl.key,
        label,
        classProficiencyKeys: classProficiencies.map((p) => p.key),
        meleeOnly: weaponMasteryMeleeOnly(found.progressionRows, cl.level),
        count: weaponMasteryCountForClass,
      });
    }
  }

  // Traits d'espece a choix (V3.1-4, « Competent » humain, « Sens
  // aiguises » elfe) : leur `proficiency_choices` vit sur la fiche du TRAIT,
  // jamais sur celle de l'espece — un second lot, seulement s'il y a des
  // traits. Ajoutes APRES les choix de classe : une competence proposee par
  // les deux va d'abord a la classe (`routeSkillChoices`).
  const traitChoicesInsertAt = remainingChoices.length;

  // Regle universelle 2024 (retour utilisateur, V2-G1, point 3) : le SRD
  // 5.2.1 ne rattache plus AUCUNE langue a l'espece ni a l'historique
  // (contrairement a 2014, qui les accorde par espece — `mapSpeciesModifiers`
  // au-dessus) : la regle generale du personnage s'applique alors ("Choisissez
  // vos langues", data/srd/fr-source/srd-5.2.1-fr.txt : "Le commun, plus deux
  // langues determinees au hasard ou choisies"). Jamais tabulee nulle part
  // dans le SRD structure faute d'un champ dedie, donc jamais deduite d'une
  // fiche — codee ici comme repli explicite. Ne se declenche jamais sous une
  // regle qui fournit deja ses propres langues (2014) : `languages` porte
  // alors deja au moins le Commun via l'espece, et ce bloc reste muet.
  if (languages.length === 0 && !remainingChoices.some((c) => c.kind === "language")) {
    languages.push({ key: "common", name: "Common", source: "Personnage" });
    remainingChoices.push({
      id: "character.languages",
      label: "Langues",
      count: 2,
      options: clesDesLangues.filter((l) => l !== LE_COMMUN.key),
      kind: "language",
      origin: "character",
    });
  }

  // Aptitudes de classe/dons accordes ET maitrises resolubles en UN seul
  // aller-retour de chips + un seul de traductions (V2-G1 suite, retour
  // utilisateur : "lenteur generale" persistante) — les deux etaient avant
  // deux paires sequentielles independantes (`listRulesetEntryChipsByKeys` +
  // `listTranslationsForEntries`), jamais fusionnees alors qu'elles portent
  // exactement la meme forme (cle -> nom traduit). `mapProficiencies` ne
  // connait que le nom brut du SRD (`p.name`), jamais le nom traduit de la
  // fiche de regle qu'un index d'outil/arme/armure resout pourtant souvent
  // (ex. "thieves-tools" a bien sa propre fiche Objet) ; les categories
  // generiques sans fiche propre (ex. "daggers", "light-armor" —
  // `Proficiencies` est explicitement exclue de l'import,
  // scripts/ingest-srd.ts `SKIPPED_CATEGORIES`) retombent sur
  // `WEAPON_ARMOR_PROFICIENCY_LABELS_FR`, un lexique statique dedie.
  const featureKeys = [...extraFeatureKeys.keys()];
  const proficiencyKeys = [...new Set(proficiencies.map((p) => p.key))];
  const combinedKeys = [...new Set([...featureKeys, ...proficiencyKeys])];
  const [weaponPool, traitBatch, chipsAndNames, resolvedFeatureBlocksOrNull] = await Promise.all([
    weaponPoolPromise,
    traitBatchPromise,
    combinedKeys.length > 0 ? fetchChipsWithNames(supabase, rulesetId, combinedKeys, locale) : Promise.resolve(null),
    combinedKeys.length > 0 ? resolveEntryBlocksInRulesetBatch(supabase, rulesetId, featureKeys) : Promise.resolve(null),
  ]);

  // Insertions a leur place d'origine, de la plus loin a la plus proche
  // (une insertion ne decale jamais une place situee avant elle) : les
  // traits apres les choix de classe, chaque maitrise d'armes apres les
  // competences de sa classe.
  if (speciesEntry && traitBatch) {
    const traitChoices: RemainingChoice[] = [];
    // V3.1-121 : les effets passifs d'un trait (bloc `modifiers`, ex.
    // Ténacité naine) s'ajoutent a la feature de l'espece, en couche 2 comme
    // ses bonus de caracteristique ; leur etiquette est le nom du trait, pour
    // que la fiche affiche « Ténacité naine » dans les sources des PV.
    const speciesFeature = selection.species ? features[`species:${selection.species}`] : undefined;
    for (const traitKey of speciesTraitKeysAll) {
      const trait = traitBatch.get(traitKey);
      if (!trait) continue;
      if (speciesFeature && trait.modifiers.length > 0) {
        speciesFeature.modifiers.push(...resolveDeclaredModifiers(trait.modifiers, traitKey, trait.name, 2));
      }
      // V3.1-163 : un trait qui se JOUE (activation, ressource : Chance du halfelin) devient une aptitude
      // de la fiche, sous sa propre clé ; ses modificateurs restent sur l'espèce (jamais comptés deux fois).
      if (trait.activation || (trait.resources?.length ?? 0) > 0 || (trait.rollOptions?.length ?? 0) > 0) {
        features[traitKey] = {
          key: traitKey,
          label: trait.name,
          source: `species:${selection.species ?? ""}`,
          modifiers: [],
          ...(trait.activation ? { activation: trait.activation } : {}),
          ...((trait.resources?.length ?? 0) > 0 ? { resources: trait.resources } : {}),
          ...((trait.rollOptions?.length ?? 0) > 0 ? { rollOptions: trait.rollOptions } : {}),
        };
      }
      // V3.1-116 : un trait qui porte un bloc `choices` (Compétent, Sens
      // aiguisés, lignages) passe par le mécanisme générique ; le choix de
      // compétence lu dans le SRD ne s'y ajoute pas, il serait en double.
      if (trait.choices) {
        addChoices(traitKey, trait.name, 2, trait.choices, { origin: "species" });
        continue;
      }
      for (const choice of extractSkillChoices(trait.fields)) {
        traitChoices.push({
          id: `${traitKey}.skills`,
          label: `${speciesEntry.name} — ${trait.name}`,
          count: choice.count,
          options: choice.options,
          kind: "skill",
          origin: "species",
        });
      }
    }
    // Compétent, Sens aiguisés : à la même place et sous la même clé qu'avant le mécanisme générique.
    const traitSources = choiceSources.filter((s) => speciesTraitKeysAll.includes(s.key));
    traitChoices.push(...simpleGrantChoices(traitSources, characterLevel, clesDesLangues).map((c) => ({ ...c, origin: "species" as const })));
    remainingChoices.splice(traitChoicesInsertAt, 0, ...traitChoices);
  }
  if (weaponPool) {
    for (const pending of [...pendingWeaponMastery].reverse()) {
      const options = weaponMasteryOptions(pending.classProficiencyKeys, weaponPool, pending.meleeOnly);
      if (options.length === 0) continue;
      remainingChoices.splice(pending.insertAt, 0, {
        id: `${pending.classKey}.weapon_mastery`,
        label: `${pending.label} — maîtrise d'armes`,
        count: pending.count,
        options,
        kind: "weapon_mastery",
        origin: "class",
      });
    }
  }

  if (chipsAndNames && resolvedFeatureBlocksOrNull) {
    const { chips, nameByChipEntryId } = chipsAndNames;
    const resolvedFeatureBlocks = resolvedFeatureBlocksOrNull;
    const chipByKey = new Map(chips.map((c) => [c.entry_key, c]));

    // Modificateurs generiques d'une aptitude/don (bloc `modifiers`, retour
    // utilisateur : "un don maison qui affecte reellement la fiche") — toutes
    // les cles EN UNE PASSE (audit de performance ulterieur ; `resolveEntryBlocksInRulesetBatch`,
    // meme raison que l'equipement plus bas). Passe par ce moteur
    // (override-aware, jamais `listRulesetEntryChipsByKeys` ci-dessus qui ne
    // lit QUE `ruleset_entries` — un don maison qui ne vit que dans
    // `ruleset_overrides`, comme n'importe quelle fiche cree via
    // `importRulesetEntries`, resout quand meme ici). Lu plus haut, en meme
    // temps que les autres lectures (V3.1-62).
    const declaredModifiersByKey = new Map(
      featureKeys.map((fk): [string, DeclaredModifier[]] => {
        const data = resolvedFeatureBlocks.get(fk)?.blocksByType.get("modifiers") as { modifiers: DeclaredModifier[] } | undefined;
        return [fk, data?.modifiers ?? []];
      })
    );

    for (const fk of featureKeys) {
      const chip = chipByKey.get(fk);
      const source = extraFeatureKeys.get(fk) ?? "class:inconnue";
      // Sans chip : une aptitude ajoutee apres coup (`add_entry`, elle ne vit
      // que dans `ruleset_overrides`, jamais dans `ruleset_entries` que lit
      // `listRulesetEntryChipsByKeys`). Son nom est deja porte par
      // `resolvedFeatureBlocks`, resolu juste au-dessus pour ses modificateurs
      // — le prendre la evite de retomber sur la cle technique brute dans la
      // colonne source de l'onglet Traits et dans les libelles de
      // modificateurs, et ne coute aucune requete de plus.
      const label = chip ? (nameByChipEntryId.get(chip.id) ?? entryNameFrom(chip)) : (resolvedFeatureBlocks.get(fk)?.name ?? fk);
      const modifiers = resolveDeclaredModifiers(declaredModifiersByKey.get(fk) ?? [], fk, label, layerForFeatureSource(source));
      // V3.1-129 : ressources déclarées (Conduit divin…), déjà lues avec les blocs de l'aptitude : aucune requête de plus.
      const resources = declaredResources(resolvedFeatureBlocks.get(fk)?.blocksByType.get("resources"));
      const activation = declaredActivation(resolvedFeatureBlocks.get(fk)?.blocksByType.get("activation"));
      const optionsAuJet = declaredRollOptions(resolvedFeatureBlocks.get(fk)?.blocksByType.get("roll_options"));
      const echecs = declaredForcedSaveFailures(resolvedFeatureBlocks.get(fk)?.blocksByType.get("forced_save_failures"));
      // V3.1-171 (ADR 0077) : les auras et retouches du bloc `modifiers` (Aura de protection, Aura étendue).
      const extras = zModifiersBlockData.safeParse(resolvedFeatureBlocks.get(fk)?.blocksByType.get("modifiers"));
      const auras = extras.success ? (extras.data.auras ?? []) : [];
      const patches = extras.success ? (extras.data.patches ?? []) : [];
      // V4-197 : les armes que donne la règle (Lames psychiques).
      const armes = extras.success ? (extras.data.weapons ?? []) : [];
      // V4-56 : les prérequis lus sur le bloc `prerequisites` résolu (v2), plus sur `source_raw`.
      const prerequis = zPrerequisitesBlockData.safeParse(resolvedFeatureBlocks.get(fk)?.blocksByType.get("prerequisites"));
      // V4-57 (ADR 0155) : les sorts accordés d'office (domaine, serment, cercle ; sort fixe d'un don).
      const accordes = zGrantedSpellsBlockData.safeParse(resolvedFeatureBlocks.get(fk)?.blocksByType.get("granted_spells"));
      const spells = accordes.success ? grantedFeatureSpells(accordes.data.spells, featureClassKeyOf(source)) : [];
      const jouable = {
        ...(prerequis.success ? { prerequisites: prerequis.data.all } : {}),
        ...(spells.length > 0 ? { spells } : {}),
        ...(resources.length > 0 ? { resources } : {}),
        ...(activation ? { activation } : {}),
        ...(optionsAuJet.length > 0 ? { rollOptions: optionsAuJet } : {}),
        ...(echecs.length > 0 ? { forcedSaveFailures: echecs } : {}),
        ...(auras.length > 0 ? { auras } : {}),
        ...(patches.length > 0 ? { patches } : {}),
        ...(armes.length > 0 ? { weapons: armes } : {}),
      };
      // V3.1-199 : la progression du SRD liste les aptitudes de la sous-classe d'exemple (Mots cinglants
      // du Collège du Savoir) : elles ne reviennent qu'à qui a choisi cette sous-classe.
      if (source.startsWith("class:") && chip && belongsToAnotherSubclass(chip.source_raw, subclassByClass.get(source.slice(6)))) continue;
      // V3.1-49 : une aptitude de classe ouvre ses choix au niveau de SA classe (Expertise du roublard au niveau 6 de roublard).
      const featureClassKey = source.startsWith("class:") ? source.slice(6) : undefined;
      const sousClasse = subclassFeatureOwner.get(fk);
      // V4-57 : une aptitude de sous-classe garde la clé de choix stockée depuis V3.1-117.
      const cleDesChoix = sousClasse ? subclassChoiceKey(sousClasse, chip ? entryNameFrom(chip) : (resolvedFeatureBlocks.get(fk)?.name ?? fk)) : fk;
      addChoices(
        cleDesChoix,
        label,
        layerForFeatureSource(source),
        parseChoicesBlock(resolvedFeatureBlocks.get(fk)?.blocksByType.get("choices")),
        featureClassKey ? { origin: "class", classKey: featureClassKey } : { origin: source.startsWith("background:") ? "background" : "species" }
      );
      const prefixeDesChoix = cleDesChoix !== fk ? { choicePrefix: cleDesChoix } : {};
      features[fk] = chip
        ? { key: fk, label, source, modifiers, ...jouable, ...prefixeDesChoix }
        : // Aucune ligne `ruleset_entries` : fiche maison (label resolu
          // ci-dessus) ou, plus rarement, aptitude jamais importee (label =
          // cle brute). Conservee dans les deux cas pour que
          // build.featureKeys puisse la referencer sans faire echouer
          // characterSheet().
          { key: fk, label, source, modifiers, ...jouable, ...prefixeDesChoix };
      const donnees = techniques.get(fk);
      if (donnees && source === sourceDeTechnique(donnees[0]!)) Object.assign(features, techniqueEnAptitudes(features[fk], donnees));
    }

    for (const p of proficiencies) {
      const chip = chipByKey.get(p.key);
      const resolved = chip ? (nameByChipEntryId.get(chip.id) ?? entryNameFrom(chip)) : undefined;
      p.name = resolved ?? (locale !== "en" ? WEAPON_ARMOR_PROFICIENCY_LABELS_FR[p.key] : undefined) ?? p.name;
    }
  }

  // Langues : `extractLanguages` ne connait que le nom brut du SRD ("Common",
  // "Dwarvish"), affiche tel quel dans l'onglet Traits alors que les boutons
  // de choix juste au-dessus, eux, sont en francais (`LANGUAGE_LABELS_FR`).
  // Meme lexique statique, meme motif que les maitrises ci-dessus : une
  // langue du SRD n'a pas de fiche de regle propre d'ou tirer un nom traduit
  // (`Languages` est exclue de l'import, scripts/ingest-srd.ts).
  if (locale !== "en") {
    for (const l of languages) l.name = LANGUAGE_LABELS_FR[l.key as LanguageKey] ?? l.name;
  }

  // V3.1-118 : chaque niveau d'amélioration accorde un don général (l'amélioration de caractéristique en est un).
  // Seuls les niveaux atteints : un choix au-delà resterait fermé, et le catalogue des dons généraux ne se charge pas pour rien (quotas).
  const asiAtteints = Object.fromEntries(
    Object.entries(asiGrantedLevels).map(([k, niveaux]) => [k, niveaux.filter((n) => n <= (selection.classes.find((c) => c.key === k)?.level ?? 0))])
  );
  choiceSources.push(...asiFeatSources(asiAtteints, Object.fromEntries(Object.entries(classes).map(([k, c]) => [k, c.label]))));

  // V3.1-116 : le catalogue des dons, seulement si un choix en désigne un.
  const featCategories = new Set<string | null>();
  for (const s of choiceSources) featCategoriesOf(s.grants, featCategories);
  const featCatalog = featCategories.size > 0 ? await fetchFeatCatalog(supabase, rulesetId, featCategories, locale) : {};

  return {
    ruleset: { classes, features, ...(characterRules ? { characterRules } : {}), ...(competences ? { competences, dons } : {}) },
    remainingChoices,
    proficiencies,
    languages,
    gameLanguages,
    asiGrantedLevels,
    backgroundAbilityScores,
    choiceSources,
    choicePresets,
    featCatalog,
  };
}

interface EquipmentBlocks {
  fields: Record<string, unknown>;
  weapon?: WeaponBlockData;
  armor?: ArmorBlockData;
  itemProperties?: ItemPropertiesBlockData;
}

/**
 * Blocs mecaniques d'un objet d'equipement, base + TOUTES les surcharges de
 * la chaine (`resolveEntryBlocksInRuleset`, V1-A4/V1-D4) — contrairement a
 * `fetchEntryFields` ci-dessus (espece/historique/classe, jamais surcharge-
 * aware, hors de portee de ce correctif), une fiche qui n'existe que par
 * une surcharge `add_entry` (aucune ligne `ruleset_entries`, arme maison
 * V1-D4) doit resoudre ici. `weapon`/`armor`/`itemProperties` : les blocs
 * dedies (V1-D1/V1-D2) quand ils existent — `fields` (`custom_table`) reste
 * le repli pour tout contenu qui n'en a pas (une fiche maison n'en ecrit
 * aucun, V1-D4 : `createHomebrewWeapon` ne pose qu'un bloc `weapon`).
 */
/** V4-59 (ADR 0157) : ce que fait la fiche d'un objet magique, lu dans ses blocs déjà chargés. */
/** V4-59 : ce que l'écran de la fiche lit d'un objet magique (ses modificateurs pour la CA affichée, son lien, ce qu'il reçoit). */
export interface ObjetMagiqueVue {
  modifiers: DeclaredModifier[];
  requiresAttunement: boolean;
  receives?: ItemReceives;
}

export interface ObjetMagiqueLu {
  modifiers: DeclaredModifier[];
  activation: ActivationBlockData | null;
  requiresAttunement: boolean;
  attunementBy?: AttunementBy;
  receives?: ItemReceives;
}

/** V4-102 : la rareté, la catégorie et l'usage d'un objet magique, et s'il se pose sur une arme ou une armure. */
export interface FicheRare {
  rarete: string | null;
  categorie: string | null;
  consommable: boolean;
  recoit: boolean;
}

export function ficheRare(key: string, blocs: ResolvedEntryBlocks | null | undefined): FicheRare | null {
  if (blocs?.entryType !== "magic_item") return null;
  const props = zItemPropertiesBlockData.safeParse(blocs.blocksByType.get("item_properties"));
  if (!props.success) return null;
  const act = zActivationBlockData.safeParse(blocs.blocksByType.get("activation"));
  return { rarete: props.data.rarity ?? null, categorie: props.data.category ?? null, consommable: estConsommable(props.data.category, act.success ? act.data : null, key), recoit: props.data.receives !== undefined };
}

function objetMagiqueLu(key: string, blocks: ReadonlyMap<string, unknown> | undefined, props: ItemPropertiesBlockData | undefined): ObjetMagiqueLu | null {
  if (!blocks) return null;
  const mods = blocks.get("modifiers");
  const modsLus = mods ? zModifiersBlockData.safeParse(mods) : null;
  if (modsLus && !modsLus.success) console.error("Modificateurs d'objet mal formés, ignorés", key, modsLus.error.issues[0]?.message);
  const act = blocks.get("activation");
  const actLue = act ? zActivationBlockData.safeParse(act) : null;
  if (actLue && !actLue.success) console.error("Activations d'objet mal formées, ignorées", key, actLue.error.issues[0]?.message);
  const modifiers = modsLus?.success ? modsLus.data.modifiers : [];
  const activation = actLue?.success ? actLue.data : null;
  if (modifiers.length === 0 && !activation && !props?.receives && !props?.attunement_by) return null;
  return {
    modifiers,
    activation,
    requiresAttunement: props?.requires_attunement === true,
    ...(props?.attunement_by ? { attunementBy: props.attunement_by } : {}),
    ...(props?.receives ? { receives: props.receives } : {}),
  };
}

function equipmentBlocksFromResolved(resolved: Awaited<ReturnType<typeof resolveEntryBlocksInRuleset>>): EquipmentBlocks | null {
  if (!resolved) return null;
  const customTable = resolved.blocksByType.get("custom_table") as { rows: CustomTableRow[] } | undefined;
  return {
    fields: customTable ? parseCustomTableFields(customTable.rows) : {},
    weapon: resolved.blocksByType.get("weapon") as WeaponBlockData | undefined,
    armor: resolved.blocksByType.get("armor") as ArmorBlockData | undefined,
    itemProperties: resolved.blocksByType.get("item_properties") as ItemPropertiesBlockData | undefined,
  };
}

async function fetchEquipmentBlocks(supabase: TypedClient, rulesetId: string, key: string): Promise<EquipmentBlocks | null> {
  return equipmentBlocksFromResolved(await resolveEntryBlocksInRuleset(supabase, rulesetId, key));
}

/**
 * Armure/arme/poids/cout d'un lot d'objets d'equipement EN UNE PASSE (V2-G1
 * suite ; batch inter-cles, audit de performance ulterieur, retour
 * utilisateur : "lenteur generale" persistante) — appeler
 * `resolveEquipmentArmorData`/`resolveEquipmentWeaponData`/
 * `resolveEquipmentWeight`/`resolveEquipmentCost` separement sur le MEME lot
 * de cles (ce que faisaient l'API et `characterActions.ts`) refaisait
 * `fetchEquipmentBlocks` — chain-walk + surcharges incluses, le plus couteux
 * des deux repartiteurs ci-dessus — 3 ou 4 fois pour chaque objet.
 * `resolveEntryBlocksInRulesetBatch` va plus loin : meme pour un seul appel
 * `fetchEquipmentBlocks` par objet, chaque objet payait son propre
 * aller-retour entree/blocs/surcharges — desormais 3 requetes pour TOUT le
 * lot, quelle que soit sa taille.
 */
export async function resolveEquipmentData(
  supabase: TypedClient,
  rulesetId: string,
  keys: readonly string[]
): Promise<{
  armor: Record<string, ArmorData | null>;
  weapon: Record<string, WeaponData | null>;
  weight: Record<string, number | null>;
  cost: Record<string, ItemCost | null>;
  /** V4-111 (brique A5) : les ressources que déclare l'objet (ses charges), et s'il demande un lien. Même lot, aucune lecture de plus. */
  resources: Record<string, { resources: RuleResource[]; requiresAttunement: boolean } | null>;
  /**
   * V4-59 (ADR 0157) : ce que fait la fiche d'un objet magique — ses modificateurs (bloc `modifiers`), ses activations
   * (« lance un sort »), sa restriction d'harmonisation lisible. Même lot, aucune lecture de plus.
   */
  magic: Record<string, ObjetMagiqueLu | null>;
  /** V4-102 : ce qui fait l'estimation d'un objet magique ; absent pour tout autre objet. Même lot, aucune lecture de plus. */
  rares: Record<string, FicheRare>;
}> {
  const rares: Record<string, FicheRare> = {};
  const magic: Record<string, ObjetMagiqueLu | null> = {};
  const resources: Record<string, { resources: RuleResource[]; requiresAttunement: boolean } | null> = {};
  const armor: Record<string, ArmorData | null> = {};
  const weapon: Record<string, WeaponData | null> = {};
  const weight: Record<string, number | null> = {};
  const cost: Record<string, ItemCost | null> = {};

  const resolvedByKey = await resolveEntryBlocksInRulesetBatch(supabase, rulesetId, keys);
  for (const key of keys) {
    const found = equipmentBlocksFromResolved(resolvedByKey.get(key) ?? null);

    armor[key] = found ? (found.armor ? armorDataFromBlock(found.armor) : parseArmorData(found.fields)) : null;
    weapon[key] = found ? (found.weapon ? weaponDataFromBlock(found.weapon) : parseWeaponData(found.fields)) : null;
    // V3.1-53 : un objet vendu par lot pèse et coûte à l'unité, l'inventaire comptant des unités.
    const lot = found?.itemProperties?.bundle_size;
    const dedicatedWeight = found?.weapon?.weight ?? found?.armor?.weight ?? found?.itemProperties?.weight;
    weight[key] = found ? perUnitWeight(dedicatedWeight !== undefined ? weightFromQuantity(dedicatedWeight) : parseItemWeight(found.fields), lot) : null;
    const dedicatedCost = found?.weapon?.cost ?? found?.armor?.cost ?? found?.itemProperties?.cost;
    cost[key] = found ? perUnitCost(dedicatedCost !== undefined ? costFromQuantity(dedicatedCost) : parseItemCost(found.fields), lot) : null;
    const declarees = resolvedByKey.get(key)?.blocksByType.get("resources");
    const parsed = declarees ? zRuleResourcesBlockData.safeParse(declarees) : null;
    if (parsed && !parsed.success) console.error("Ressources d'objet mal formées, ignorées", key, parsed.error.issues[0]?.message);
    resources[key] = parsed?.success ? { resources: parsed.data.resources, requiresAttunement: found?.itemProperties?.requires_attunement === true } : null;
    const rare = ficheRare(key, resolvedByKey.get(key));
    if (rare) rares[key] = rare;
    // V4-95 : toute fiche d'objet magique est dite magique (l'écran du MJ y propose « inconnu de… »), même sans brique.
    magic[key] = objetMagiqueLu(key, resolvedByKey.get(key)?.blocksByType, found?.itemProperties) ?? (resolvedByKey.get(key)?.entryType === "magic_item" ? { modifiers: [], activation: null, requiresAttunement: found?.itemProperties?.requires_attunement === true } : null);
  }

  return { armor, weapon, weight, cost, resources, magic, rares };
}

/** Donnees mecaniques d'armure d'un objet d'equipement, par cle de regle — `null` si l'entree n'existe pas ou n'a pas de donnees d'armure (une arme, par exemple). */
export async function resolveEquipmentArmorData(
  supabase: TypedClient,
  rulesetId: string,
  keys: readonly string[]
): Promise<Record<string, ArmorData | null>> {
  const result: Record<string, ArmorData | null> = {};
  await Promise.all(
    keys.map(async (key) => {
      const found = await fetchEquipmentBlocks(supabase, rulesetId, key);
      result[key] = found ? (found.armor ? armorDataFromBlock(found.armor) : parseArmorData(found.fields)) : null;
    })
  );
  return result;
}

/** Donnees mecaniques d'arme d'un objet d'equipement, par cle de regle — `null` si l'entree n'existe pas ou n'a pas de donnees d'arme (V1-B5, memes principes que resolveEquipmentArmorData). */
export async function resolveEquipmentWeaponData(
  supabase: TypedClient,
  rulesetId: string,
  keys: readonly string[]
): Promise<Record<string, WeaponData | null>> {
  const result: Record<string, WeaponData | null> = {};
  await Promise.all(
    keys.map(async (key) => {
      const found = await fetchEquipmentBlocks(supabase, rulesetId, key);
      result[key] = found ? (found.weapon ? weaponDataFromBlock(found.weapon) : parseWeaponData(found.fields)) : null;
    })
  );
  return result;
}

/** Poids (en livres) d'un objet d'equipement, par cle de regle — `null` si l'entree n'existe pas ou n'a pas de poids renseigne (encombrement, V1-C4 suite). */
export async function resolveEquipmentWeight(
  supabase: TypedClient,
  rulesetId: string,
  keys: readonly string[]
): Promise<Record<string, number | null>> {
  const result: Record<string, number | null> = {};
  await Promise.all(
    keys.map(async (key) => {
      const found = await fetchEquipmentBlocks(supabase, rulesetId, key);
      const dedicated = found?.weapon?.weight ?? found?.armor?.weight ?? found?.itemProperties?.weight;
      result[key] = found ? perUnitWeight(dedicated !== undefined ? weightFromQuantity(dedicated) : parseItemWeight(found.fields), found.itemProperties?.bundle_size) : null;
    })
  );
  return result;
}

/** Cout d'un objet d'equipement, par cle de regle — `null` si l'entree n'existe pas ou n'a pas de cout renseigne (onglet Inventaire, V1-C11). */
export async function resolveEquipmentCost(
  supabase: TypedClient,
  rulesetId: string,
  keys: readonly string[]
): Promise<Record<string, ItemCost | null>> {
  const result: Record<string, ItemCost | null> = {};
  await Promise.all(
    keys.map(async (key) => {
      const found = await fetchEquipmentBlocks(supabase, rulesetId, key);
      const dedicated = found?.weapon?.cost ?? found?.armor?.cost ?? found?.itemProperties?.cost;
      result[key] = found ? perUnitCost(dedicated !== undefined ? costFromQuantity(dedicated) : parseItemCost(found.fields), found.itemProperties?.bundle_size) : null;
    })
  );
  return result;
}

/**
 * Niveau d'un sort connu, par cle de regle — `null` si l'entree n'existe pas ou n'a pas de niveau renseigne (tri Magie par niveau, V1-C6).
 * V4-211 : et ses options au jet (Coup au but à l'attaque d'arme), lues dans les memes blocs, seulement pour qui en porte.
 */
export async function resolveKnownSpells(
  supabase: TypedClient,
  rulesetId: string,
  keys: readonly string[]
): Promise<{ levels: Record<string, number | null>; rollOptions: Record<string, RollOption[]> }> {
  // Locale "en" : seul le niveau de `spell_casting` (numerique, jamais traduit) est lu
  // ici, `fetchEntriesBatch` saute alors la jointure de traduction — meme
  // comportement que l'ancien `fetchEntryFields`, qui ne l'appliquait
  // jamais non plus.
  const batch = await fetchEntriesBatch(supabase, rulesetId, [...keys], "en");
  const levels: Record<string, number | null> = {};
  const rollOptions: Record<string, RollOption[]> = {};
  for (const key of keys) {
    const found = batch.get(key);
    levels[key] = found?.spell?.level ?? null;
    if (found?.rollOptions && found.rollOptions.length > 0) rollOptions[key] = found.rollOptions;
  }
  return { levels, rollOptions };
}

/** Reponse de `/api/worlds/[worldSlug]/resolved-ruleset` quand le monde n'a pas de ruleset par defaut. */
const EMPTY_RULESET_VIEW = {
  ruleset: { classes: {}, features: {} },
  remainingChoices: [],
  proficiencies: [],
  languages: [],
  gameLanguages: [] as LangueDuJeu[],
  asiGrantedLevels: {},
  backgroundAbilityScores: null,
  choiceSources: [],
  choicePresets: {},
  featCatalog: {},
  equipment: {},
  weaponByKey: {},
  weight: {},
  cost: {},
  spellLevels: {},
  spellRollOptions: {} as Record<string, RollOption[]>,
  currencySystem: DEFAULT_CURRENCY_SYSTEM,
  artefacts: {} as ArtefactsEquipables,
  objetsMagiques: {} as Record<string, ObjetMagiqueVue>,
};

/**
 * La reponse de `/api/worlds/[worldSlug]/resolved-ruleset`, construite ici
 * pour etre partagee par la route et par la page de la fiche, qui la lance
 * avec elle (V3.1-62, ADR 0056). Ruleset par defaut du monde, sans les choix
 * du personnage : exactement ce que la route a toujours rendu.
 */
export async function buildResolvedRulesetView(
  supabase: TypedClient,
  worldId: string,
  selection: { species?: string; background?: string; classes: { key: string; level: number }[]; equipmentKeys?: string[]; spellKeys?: string[]; artifactIds?: string[] },
  locale: Locale
) {
  const rulesetId = await getWorldDefaultRulesetId(supabase, worldId);
  if (!rulesetId) return EMPTY_RULESET_VIEW;
  const artifactIds = selection.artifactIds ?? [];
  // V3.1-219 (ADR 0102) : le système monétaire du monde voyage avec le ruleset résolu
  // (une résolution de fiche de plus, en parallèle ; la réponse est mise en cache 30 s côté écran).
  // AG-19 : les artéfacts du sac et leur bloc « Objet équipable », une requête de plus seulement s'il y en a.
  const [assembled, equipmentData, connus, currencySystem, artefacts] = await Promise.all([
    assembleResolvedRuleset(supabase, rulesetId, selection, locale),
    resolveEquipmentData(supabase, rulesetId, selection.equipmentKeys ?? []),
    resolveKnownSpells(supabase, rulesetId, selection.spellKeys ?? []),
    readCurrencySystem(supabase, rulesetId),
    artifactIds.length > 0 ? chargerArtefacts(supabase, artifactIds) : Promise.resolve({} as ArtefactsEquipables),
  ]);
  const { armor: equipment, weapon: weaponByKey, weight, cost } = equipmentData;
  // V4-59 : les fiches magiques du sac, sans leurs activations (le lancer se joue au serveur).
  const objetsMagiques: Record<string, ObjetMagiqueVue> = {};
  for (const [cle, m] of Object.entries(equipmentData.magic)) {
    if (m) objetsMagiques[cle] = { modifiers: m.modifiers, requiresAttunement: m.requiresAttunement, ...(m.receives ? { receives: m.receives } : {}) };
  }
  // Les sorts qu'une aptitude accorde (sous-classe) se lancent depuis la fiche comme les connus :
  // leur niveau se lit aussi, en une requête de plus, seulement s'il y en a hors des connus.
  const accordes = [
    ...new Set([
      ...Object.values(assembled.ruleset.features).flatMap((f) => (f.spells ?? []).map((sp) => sp.key)),
      ...Object.values(artefacts).flatMap((a) => a.data.spells.map((sp) => sp.key)),
    ]),
  ].filter(
    (k) => !(k in connus.levels)
  );
  const lusAccordes = accordes.length > 0 ? await resolveKnownSpells(supabase, rulesetId, accordes) : { levels: {}, rollOptions: {} };
  return { ...assembled, equipment, weaponByKey, weight, cost, spellLevels: { ...connus.levels, ...lusAccordes.levels }, spellRollOptions: { ...connus.rollOptions, ...lusAccordes.rollOptions }, currencySystem, artefacts, objetsMagiques };
}
