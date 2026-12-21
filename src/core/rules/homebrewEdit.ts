import {
  zBackgroundBlockData,
  zDescriptionBlockData,
  zWeaponBlockData,
} from "../schemas/rule-blocks/blocks";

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

function dataOf(blocks: readonly EditableBlock[], blockType: string): unknown {
  return blocks.find((b) => b.blockType === blockType)?.data;
}

function descriptionOf(blocks: readonly EditableBlock[]): { description: string; pageRef: string } {
  const parsed = zDescriptionBlockData.safeParse(dataOf(blocks, "description"));
  if (!parsed.success) return { description: "", pageRef: "" };
  return { description: parsed.data.segments.map((s) => s.text).join("\n\n"), pageRef: parsed.data.page_ref ?? "" };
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
