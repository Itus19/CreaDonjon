import { canonicalSchool } from "./afterSpell";
import {
  zBackgroundBlockData,
  zDescriptionBlockData,
  zEffectsBlockData,
  zModifiersBlockData,
  zPrerequisitesBlockData,
  zScalingBlockData,
  zSpellCastingBlockData,
  zGrantedSpellsBlockData,
  zSubclassFeaturesBlockData,
  zSubclassSpellcastingBlockData,
  zTriggersBlockData,
  zWeaponBlockData,
} from "../schemas/rule-blocks/blocks";
import type { Trigger } from "./triggers";
import { formatFormulaNode } from "../formula/format";
import { prerequisitesV1ToV2 } from "../schemas/rule-blocks/featBlocks";
import { describePrerequisite } from "./prerequisites";
import { readUnversionedSpellBlock } from "./spellForm";
import { spellSummary } from "./spellCast";
import { formatCastingTime, formatDuration, formatRange } from "./spellText";
import { SPELL_DAMAGE_TYPES, type HomebrewSpellEffectInput } from "./homebrewSpell";
import type { HomebrewSubclassFeatureInput, HomebrewSubclassSpellcastingInput } from "./homebrewSubclass";

/**
 * V3.1-2 — Rouvrir une fiche maison dans son formulaire de creation.
 *
 * Chaque formulaire « Creer un/une… » construit des blocs ; ces fonctions
 * font le chemin inverse, des blocs ecrits vers les valeurs du formulaire.
 * Pures, et testees contre les constructeurs eux-memes : ce qu'un
 * formulaire ecrit, il doit pouvoir le relire a l'identique.
 */

/** Un bloc tel que relu de la fiche : son type et sa donnee brute. */
export interface EditableBlock {
  blockType: string;
  data: unknown;
}

/** Les blocs presents avant et absents de la nouvelle version : a retirer par une surcharge `remove_block`. */
export function blockTypesToRemove(previous: readonly string[], next: readonly string[]): string[] {
  const kept = new Set(next);
  return [...new Set(previous)].filter((blockType) => !kept.has(blockType));
}

function tryPrerequisitesV2(data: unknown): unknown {
  try {
    return prerequisitesV1ToV2(data);
  } catch (err) {
    console.error("Prérequis illisibles, ignorés dans le formulaire", err);
    return null;
  }
}

function dataOf(blocks: readonly EditableBlock[], blockType: string): unknown {
  return blocks.find((b) => b.blockType === blockType)?.data;
}

function descriptionOf(blocks: readonly EditableBlock[]): { description: string; pageRef: string } {
  const parsed = zDescriptionBlockData.safeParse(dataOf(blocks, "description"));
  if (!parsed.success) return { description: "", pageRef: "" };
  return { description: parsed.data.segments.map((s) => s.text).join("\n\n"), pageRef: parsed.data.page_ref ?? "" };
}

export interface SpellFormValues {
  level: number;
  school: string;
  castingTime: string;
  range: string;
  components: ("V" | "S" | "M")[];
  material: string;
  duration: string;
  concentration: boolean;
  ritual: boolean;
  description: string;
  pageRef: string;
  effect: HomebrewSpellEffectInput | null;
  scaling: { level: number; formula: string }[];
  classKeys: string[];
}

/**
 * Vérification de V3.1-2 (17 novembre) : une fiche maison écrite avant la liste
 * fermée des types de dégâts peut porter « Psychic » ; le formulaire, puis sa
 * route, n'acceptent que la clé (`psychic`) — la fiche ne se modifiait plus. Un
 * type connu revient en clé ; un type inconnu reste tel quel, et le formulaire
 * le signale plutôt que d'en deviner un.
 */
function damageTypeKey(stored: string): string {
  const key = stored.trim().toLowerCase();
  return (SPELL_DAMAGE_TYPES as readonly string[]).includes(key) ? key : stored;
}

export function spellFormValues(blocks: readonly EditableBlock[]): SpellFormValues {
  // V4-55 : une fiche maison écrite avant la v2 se rouvre quand même (relecture sans numéro de version).
  const siblings = new Map(blocks.map((b) => [b.blockType, b.data] as const));
  const casting = zSpellCastingBlockData.safeParse(readUnversionedSpellBlock("spell_casting", dataOf(blocks, "spell_casting"), siblings));
  const c = casting.success ? casting.data : null;
  const effects = zEffectsBlockData.safeParse(readUnversionedSpellBlock("effects", dataOf(blocks, "effects"), siblings));
  const summary = effects.success ? spellSummary(effects.data) : null;

  let effect: HomebrewSpellEffectInput | null = null;
  if (summary && (summary.genre === "save" || summary.genre === "attack" || summary.formula)) {
    effect = {
      kind: summary.genre === "save" ? "save" : summary.genre === "attack" ? "attack" : "none",
      ability: summary.save?.ability ?? "dex",
      attackRange: summary.attackRange ?? "ranged",
      formula: summary.formula ? formatFormulaNode(summary.formula) : "",
      damageType: damageTypeKey(summary.damageType ?? "fire"),
      onSuccess: summary.save ? (summary.save.half ? "half" : "none") : "half",
    };
  }

  const scalingData = zScalingBlockData.safeParse(dataOf(blocks, "scaling"));
  const scaling =
    scalingData.success && scalingData.data.table
      ? Object.entries(scalingData.data.table)
          .map(([level, formula]) => ({ level: Number(level), formula: String(formula) }))
          .filter((row) => row.level !== scalingData.data.base)
          .sort((a, b) => a.level - b.level)
      : [];

  return {
    level: c?.level ?? 1,
    // V3.1-198 : l'import FR stocke « Enchantement » ; le formulaire et son schéma parlent en clés.
    school: canonicalSchool(c?.school ?? null) ?? "Evocation",
    castingTime: c ? formatCastingTime(c.casting_time) : "",
    range: c ? formatRange(c.range) : "",
    components: c?.components ?? [],
    material: c?.material?.text ?? "",
    duration: c ? formatDuration(c.duration) : "",
    concentration: c?.concentration ?? false,
    ritual: c?.ritual ?? false,
    ...descriptionOf(blocks),
    effect,
    scaling,
    classKeys: c?.classes ?? [],
  };
}

export interface SubclassFormValues {
  description: string;
  pageRef: string;
  features: HomebrewSubclassFeatureInput[];
  /** V3.1-206 : absente si la sous-classe ne lance pas de sorts. */
  spellcasting?: HomebrewSubclassSpellcastingInput;
}

/** V4-57 : une aptitude citée par la sous-classe, telle que la rouvre l'écran (sa fiche `feature`). */
export interface EditableFeatureEntry {
  entryKey: string;
  name: string;
  blocks: readonly EditableBlock[];
}

/**
 * Rouvre une sous-classe dans son formulaire. V4-57 (ADR 0155) : ses
 * aptitudes sont des fiches à part, citées par le bloc `subclass_features` ;
 * leur nom, leur texte et leurs sorts se lisent sur ces fiches (`features`).
 * Une aptitude citée mais introuvable est omise.
 */
export function subclassFormValues(blocks: readonly EditableBlock[], featureEntries: readonly EditableFeatureEntry[] = []): SubclassFormValues {
  const features = zSubclassFeaturesBlockData.safeParse(dataOf(blocks, "subclass_features"));
  const incantation = zSubclassSpellcastingBlockData.safeParse(dataOf(blocks, "subclass_spellcasting"));
  return {
    ...descriptionOf(blocks),
    ...(incantation.success
      ? {
          spellcasting: {
            ability: incantation.data.ability,
            fraction: incantation.data.caster_weight.fraction,
            ...(incantation.data.spell_list ? { spellList: incantation.data.spell_list } : {}),
            rows: incantation.data.slots.map((r) => ({
              level: r.level,
              counts: [...r.counts],
              ...(r.cantrips !== undefined ? { cantrips: r.cantrips } : {}),
              ...(r.prepared !== undefined ? { prepared: r.prepared } : {}),
            })),
          },
        }
      : {}),
    features: features.success ? features.data.features.flatMap((ref) => aptitudeDuFormulaire(ref, featureEntries)) : [],
  };
}

function aptitudeDuFormulaire(ref: { feature: string; level: number }, featureEntries: readonly EditableFeatureEntry[]): HomebrewSubclassFeatureInput[] {
  const fiche = featureEntries.find((f) => f.entryKey === ref.feature);
  if (!fiche) return [];
  const sorts = zGrantedSpellsBlockData.safeParse(dataOf(fiche.blocks, "granted_spells"));
  return [
    {
      name: fiche.name,
      level: ref.level,
      description: descriptionOf(fiche.blocks).description,
      // V3.1-203 : les sorts accordés, au format du formulaire ; absents si l'aptitude n'en a pas.
      ...(sorts.success
        ? {
            spells: sorts.data.spells.map((sp) => ({
              key: sp.key,
              alwaysPrepared: sp.always_prepared === true,
              ...(sp.free_cast && typeof sp.free_cast.uses === "number" ? { freeCast: { uses: sp.free_cast.uses, refresh: sp.free_cast.refresh } } : {}),
            })),
          }
        : {}),
    },
  ];
}

export interface FeatureFormValues {
  description: string;
  prerequisites: string[];
  /** `value` en texte, comme le champ du formulaire ; « 1 » pour un effet sans valeur (avantage, maitrise...). */
  modifiers: { target: string; op: string; value: string }[];
  triggers: Trigger[];
}

export function featureFormValues(blocks: readonly EditableBlock[]): FeatureFormValues {
  // V4-56 : le formulaire garde ses lignes de texte ; il relit la forme 1 comme la 2.
  const brut = dataOf(blocks, "prerequisites");
  const prerequisites = brut === undefined ? { success: false as const } : zPrerequisitesBlockData.safeParse(tryPrerequisitesV2(brut));
  const modifiers = zModifiersBlockData.safeParse(dataOf(blocks, "modifiers"));
  const triggers = zTriggersBlockData.safeParse(dataOf(blocks, "triggers"));
  return {
    description: descriptionOf(blocks).description,
    prerequisites: prerequisites.success ? prerequisites.data.all.map(describePrerequisite) : [],
    modifiers: modifiers.success ? modifiers.data.modifiers.map((m) => ({ target: m.target, op: m.op, value: m.value === undefined ? "1" : typeof m.value === "number" ? String(m.value) : formatFormulaNode(m.value) })) : [],
    triggers: triggers.success ? triggers.data.triggers : [],
  };
}

export interface BackgroundFormValues {
  description: string;
  abilityScores: string[];
  skillProficiencies: string[];
  toolProficiency: string;
  featKey: string;
  /** Un objet relie a une fiche garde sa cle ; un objet en texte libre garde son libelle (meme lecture que le formulaire a l'envoi). */
  equipmentOptions: { label: string; items: { key: string; quantity: number }[]; gold: string }[];
}

export function backgroundFormValues(blocks: readonly EditableBlock[]): BackgroundFormValues | null {
  const parsed = zBackgroundBlockData.safeParse(dataOf(blocks, "background"));
  if (!parsed.success) return null;
  const b = parsed.data;
  return {
    description: descriptionOf(blocks).description,
    abilityScores: b.ability_scores,
    skillProficiencies: b.skill_proficiencies,
    toolProficiency: b.tool_proficiency ?? "",
    featKey: b.feat.key,
    equipmentOptions: b.equipment_options.map((o) => ({
      label: o.label,
      items: o.items.map((it) => ({ key: it.ref?.key ?? it.label, quantity: it.quantity })),
      gold: o.gold ? String(o.gold.value) : "",
    })),
  };
}

export interface WeaponFormValues {
  description: string;
  category: "simple" | "martial";
  isRanged: boolean;
  diceCount: number;
  diceFaces: number;
  damageType: string;
  versatile: { count: number; faces: number } | null;
  propertyKeys: string[];
  masteryKey: string;
  /** Unites du bloc (pieds, livres) : le formulaire convertit en metres et kilos, comme a l'envoi. */
  rangeFt: { normal: number; long: number | null } | null;
  weightLb: number | null;
  cost: { value: number; unit: string } | null;
}

function diceOf(node: unknown): { count: number; faces: number } | null {
  const n = node as { op?: unknown; count?: unknown; faces?: unknown } | undefined;
  return n?.op === "dice" && typeof n.count === "number" && typeof n.faces === "number" ? { count: n.count, faces: n.faces } : null;
}

export function weaponFormValues(blocks: readonly EditableBlock[]): WeaponFormValues | null {
  const parsed = zWeaponBlockData.safeParse(dataOf(blocks, "weapon"));
  if (!parsed.success) return null;
  const w = parsed.data;
  const dice = diceOf(w.damage.dice) ?? { count: 1, faces: 6 };
  return {
    description: descriptionOf(blocks).description,
    category: w.category,
    isRanged: w.is_ranged,
    diceCount: dice.count,
    diceFaces: dice.faces,
    damageType: w.damage.type ?? "",
    versatile: diceOf(w.versatile_damage),
    propertyKeys: w.properties.map((p) => p.key),
    masteryKey: w.mastery?.key ?? "",
    rangeFt: w.range ? { normal: w.range.normal.value, long: w.range.long?.value ?? null } : null,
    weightLb: w.weight?.value ?? null,
    cost: w.cost ? { value: w.cost.value, unit: w.cost.unit } : null,
  };
}
