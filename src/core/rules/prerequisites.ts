import { ABILITY_LABELS, type Ability } from "./abilities";
import type { ArmorTraining, Prerequisite, PrerequisiteCapability } from "../schemas/rule-blocks/featBlocks";

/**
 * V4-56 — vérifier les prérequis d'un don (ou de toute fiche qui en porte).
 *
 * Fonctions pures : l'appelant dit ce que le personnage a (`PrerequisiteFacts`),
 * le noyau dit ce qui manque et pourquoi, en français. Une seule lecture des
 * prérequis : celle du bloc `prerequisites` v2 (l'ancienne, tirée de
 * `source_raw`, a disparu avec ce ticket).
 */

export interface PrerequisiteFacts {
  /** Niveau de personnage (toutes classes). */
  level: number;
  /** Les valeurs de caractéristique à juger. */
  scores: Readonly<Record<Ability, number>>;
  capabilities: ReadonlySet<PrerequisiteCapability>;
  armorTrainings: ReadonlySet<ArmorTraining>;
  /** V4-136 : le niveau dans chaque classe ; absent, un prérequis de niveau de classe n'est pas jugé. */
  classLevels?: Readonly<Record<string, number>>;
  /** V4-136 : les dons déjà pris (Manifestations occultes comprises) ; absent, un prérequis de don n'est pas jugé. */
  feats?: ReadonlySet<string>;
}

export interface UnmetPrerequisite {
  prerequisite: Prerequisite;
  /** « Niveau 19 ou plus (niveau 4) ». */
  reason: string;
}

const CAPABILITY_LABELS: Readonly<Record<PrerequisiteCapability, string>> = {
  spellcasting: "Sorts",
  pact_magic: "Magie de pacte",
  fighting_style: "Style de combat",
};

const ARMOR_LABELS: Readonly<Record<ArmorTraining, string>> = {
  light: "armures légères",
  medium: "armures intermédiaires",
  heavy: "armures lourdes",
  shield: "boucliers",
};

/** « a, b ou c ». */
function orList(words: readonly string[]): string {
  if (words.length <= 1) return words.join("");
  return `${words.slice(0, -1).join(", ")} ou ${words[words.length - 1]}`;
}

/** Le prérequis en clair, tel que la fiche l'affiche. */
export function describePrerequisite(p: Prerequisite): string {
  switch (p.kind) {
    case "level":
      return `Niveau ${p.min} ou plus`;
    case "ability": {
      const mins = new Set(p.any.map((a) => a.min));
      if (mins.size === 1) return `${orList(p.any.map((a) => ABILITY_LABELS[a.ability]))} ${p.any[0].min} ou plus`;
      return orList(p.any.map((a) => `${ABILITY_LABELS[a.ability]} ${a.min} ou plus`));
    }
    case "capability":
      return `Capacité ${orList(p.any.map((c) => CAPABILITY_LABELS[c]))}`;
    case "armor_training":
      return `Formation aux ${orList(p.any.map((t) => ARMOR_LABELS[t]))}`;
    case "text":
      return p.text;
    case "class_level":
      return `${p.label ?? p.class} de niveau ${p.min} ou plus`;
    case "feat":
      return p.label ?? p.key;
  }
}

/** Une condition tient-elle ? `null` : le moteur ne sait pas la lire (`text`), la table tranche. */
export function prerequisiteMet(p: Prerequisite, facts: PrerequisiteFacts): boolean | null {
  switch (p.kind) {
    case "level":
      return facts.level >= p.min;
    case "ability":
      return p.any.some((a) => facts.scores[a.ability] >= a.min);
    case "capability":
      return p.any.some((c) => facts.capabilities.has(c));
    case "armor_training":
      return p.any.some((t) => facts.armorTrainings.has(t));
    case "text":
      return null;
    case "class_level":
      return facts.classLevels ? (facts.classLevels[p.class] ?? 0) >= p.min : null;
    case "feat":
      return facts.feats ? facts.feats.has(p.key) : null;
  }
}

function why(p: Prerequisite, facts: PrerequisiteFacts): string {
  switch (p.kind) {
    case "level":
      return `niveau ${facts.level}`;
    case "ability":
      return p.any.map((a) => `${ABILITY_LABELS[a.ability]} ${facts.scores[a.ability]}`).join(", ");
    case "capability":
    case "armor_training":
      return "absente";
    case "text":
      return "";
    case "class_level":
      return `niveau ${facts.classLevels?.[p.class] ?? 0}`;
    case "feat":
      return "non pris";
  }
}

/** Ce qui manque, avec la raison. Vide : tout tient (une condition en texte ne bloque jamais). */
export function unmetPrerequisites(all: readonly Prerequisite[], facts: PrerequisiteFacts): UnmetPrerequisite[] {
  return all
    .filter((p) => prerequisiteMet(p, facts) === false)
    .map((p) => ({ prerequisite: p, reason: `${describePrerequisite(p)} (${why(p, facts)})` }));
}

/**
 * Les capacités d'un personnage, tirées de ce que le moteur sait déjà : la
 * magie de ses classes (`kind: "pact"` pour l'occultiste) et les aptitudes
 * qu'il possède (« …-fighting-style », « …-spellcasting » d'une sous-classe).
 */
export function capabilitiesOf(
  classSpellcasting: readonly ({ kind?: string } | undefined)[],
  featureKeys: readonly string[]
): Set<PrerequisiteCapability> {
  const out = new Set<PrerequisiteCapability>();
  for (const sc of classSpellcasting) {
    if (!sc) continue;
    out.add(sc.kind === "pact" ? "pact_magic" : "spellcasting");
  }
  for (const key of featureKeys) {
    if (/fighting-style/.test(key)) out.add("fighting_style");
    if (/(^|-)spellcasting$/.test(key)) out.add("spellcasting");
    if (/(^|-)pact-magic$/.test(key)) out.add("pact_magic");
  }
  return out;
}

const ARMOR_KEYS: Readonly<Record<string, readonly ArmorTraining[]>> = {
  "all-armor": ["light", "medium", "heavy"],
  "light-armor": ["light"],
  "medium-armor": ["medium"],
  "heavy-armor": ["heavy"],
  shields: ["shield"],
  "prof.armor.light": ["light"],
  "prof.armor.medium": ["medium"],
  "prof.armor.heavy": ["heavy"],
  "prof.armor.shield": ["shield"],
};

/** Les formations d'armure, d'après les clés de maîtrise du SRD (« all-armor », « shields ») ou les cibles de la fiche (« prof.armor.light »). */
export function armorTrainingsOf(keys: readonly string[]): Set<ArmorTraining> {
  return new Set(keys.flatMap((k) => ARMOR_KEYS[k] ?? []));
}
