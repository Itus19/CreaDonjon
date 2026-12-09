import { evaluate, UnknownReferenceError, type FormulaNode } from "@/src/core/formula";
import type { Rng } from "@/src/core/dice/rng";
import type { StatBlockBlockData } from "@/src/core/schemas/rule-blocks";

/**
 * V4-117 (brique C15) — le profil d'une créature convoquée, calculé au lancer
 * depuis les formules de sa fiche (`stat_block.profile_formulas`) et les
 * nombres du lancer : `slot.level` (le niveau de l'emplacement) et ceux du
 * lanceur (`proficiency`, `spell_attack_bonus`, `spell_save_dc`…).
 *
 * Le profil n'est jamais stocké sur la fiche (règle 16) : le service le pose
 * sur la ligne de combat de la créature, qui disparaît avec elle.
 */
export interface CreatureProfile {
  armor_class: number;
  hit_points: number;
  /** `null` : la formule lit un nombre du lanceur qu'on n'a pas (la carte du sort, hors lancer). */
  proficiency_bonus: number | null;
  attack_bonus: number | null;
  save_dc: number | null;
  /** Le nombre d'attaques de la multiattaque, quand la fiche le fait suivre le niveau. */
  multiattack_count: number | null;
}

/**
 * Des dés dans un profil comptent leur moyenne : le même profil pour toute la
 * table, sans tirage caché (le SRD donne des PV fixes à chaque convocation).
 */
const SANS_TIRAGE: Rng = { nextInt: () => 0 };

/** `undefined` : pas de formule ; `null` : la formule lit un nombre absent. */
function valeur(node: FormulaNode | undefined, refs: Readonly<Record<string, number>>): number | null | undefined {
  if (!node) return undefined;
  try {
    return Math.floor(evaluate(node, refs, SANS_TIRAGE, "average").value);
  } catch (err) {
    // catch-attendu : un nombre du lanceur manque (carte du sort sans lanceur) ; toute autre erreur remonte.
    if (err instanceof UnknownReferenceError) return null;
    throw err;
  }
}

export function creatureProfile(stat: StatBlockBlockData, refs: Readonly<Record<string, number>>): CreatureProfile {
  const pf = stat.profile_formulas;
  const ca = valeur(pf?.armor_class, refs);
  const pv = valeur(pf?.hit_points, refs);
  const pb = valeur(pf?.proficiency_bonus, refs);
  return {
    // La CA et les PV ne sont jamais inconnus : sans la formule (ou sans ses nombres), la fiche fait foi.
    armor_class: Math.max(1, ca ?? stat.armor_class),
    hit_points: Math.max(1, pv ?? stat.hit_points),
    proficiency_bonus: pb === undefined ? stat.proficiency_bonus : pb,
    attack_bonus: valeur(pf?.attack_bonus, refs) ?? null,
    save_dc: valeur(pf?.save_dc, refs) ?? null,
    multiattack_count: valeur(pf?.multiattack_count, refs) ?? null,
  };
}

/** Les niveaux d'emplacement du sélecteur de la carte : du niveau de base au 9 ; aucun sans profil en formules. */
export function slotLevelsOfProfile(stat: StatBlockBlockData): number[] {
  const base = stat.profile_formulas?.base_level;
  if (base === undefined) return [];
  return Array.from({ length: 10 - Math.max(1, base) }, (_, i) => Math.max(1, base) + i);
}

function refsDe(node: FormulaNode, out: Set<string>): void {
  if (node.op === "ref") {
    out.add(node.name);
    return;
  }
  if (node.op === "dice") {
    if (typeof node.count !== "number") refsDe(node.count, out);
    if (typeof node.faces !== "number") refsDe(node.faces, out);
    return;
  }
  if ("args" in node) for (const a of node.args) refsDe(a, out);
}

/** Les nombres que lisent les formules du profil, triés : ce que le lancer doit fournir. */
export function profileFormulaRefs(stat: StatBlockBlockData): string[] {
  const out = new Set<string>();
  const pf = stat.profile_formulas;
  if (pf) for (const node of [pf.armor_class, pf.hit_points, pf.proficiency_bonus, pf.attack_bonus, pf.save_dc, pf.multiattack_count]) if (node) refsDe(node, out);
  return [...out].sort();
}

/**
 * Les créatures que cite une fiche par ses effets `summon` (activation,
 * charge d'effets, variantes, déclencheurs), dans l'ordre, sans doublon :
 * la fiche de sort en montre la carte (esquisse A de l'auteur, V4-117).
 */
export function summonedCreatureKeys(blocks: readonly { blockType: string; data: unknown }[]): string[] {
  const out: string[] = [];
  const visiter = (v: unknown): void => {
    if (Array.isArray(v)) {
      for (const x of v) visiter(x);
      return;
    }
    if (v === null || typeof v !== "object") return;
    const o = v as Record<string, unknown>;
    if (o.action === "summon" && typeof o.creature === "string" && o.creature !== "" && !out.includes(o.creature)) out.push(o.creature);
    for (const x of Object.values(o)) visiter(x);
  };
  for (const b of blocks) visiter(b.data);
  return out;
}
