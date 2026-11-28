import type { EffectsBlockData } from "../schemas/rule-blocks/blocks";

/**
 * V3.2-96 — Lancer un sort en solo : ce que le moteur sait en jouer, et où
 * le lancer. Module pur ; le serveur (`soloSpells.ts`) lit la fiche de
 * règle et l'état de jeu, puis s'en remet à ces fonctions.
 *
 * Le genre se lit sur le PREMIER effet du sort, exactement comme les boutons
 * de la fiche et de l'écran d'initiative (`classerSort`, lib/ui/initiative.ts) :
 * un seul critère dans toute l'app, jamais deux lectures qui divergent.
 */

/**
 * - `attack` : un jet d'attaque de sort contre la CA de la cible ;
 * - `save` : la cible sauvegarde contre le DD de sorts du lanceur ;
 * - `heal` : une formule sans type de dégâts, des soins ;
 * - `damage` : des dégâts typés sans jet (Projectile magique) ;
 * - `narrative` : rien que le moteur sache jouer — l'emplacement se dépense,
 *   l'effet est laissé au récit, et l'écran le dit.
 */
export type SpellGenre = "attack" | "save" | "heal" | "damage" | "narrative";

export function spellGenre(effects: EffectsBlockData | undefined): SpellGenre {
  const first = effects?.effects[0];
  if (!first) return "narrative";
  if (first.attack) return "attack";
  if (first.save) return "save";
  if (first.formula && !first.damage_type) return "heal";
  if (first.formula) return "damage";
  return "narrative";
}

/** Un soin peut se lancer sur soi ; un effet laissé au récit n'a besoin de personne. Le reste vise quelqu'un. */
export function spellNeedsTarget(genre: SpellGenre): boolean {
  return genre === "attack" || genre === "save" || genre === "damage";
}

export interface SlotChoice {
  level: number;
  remaining: number;
  /** V3.1-113 (ADR 0045) : un emplacement ordinaire, ou la réserve de pacte. Les deux ne se mélangent jamais. */
  pool: "slots" | "pact";
}

/**
 * Les niveaux d'emplacement où ce sort peut partir, du plus bas au plus haut,
 * avec ce qu'il en reste. Un sort mineur n'en demande aucun (liste vide).
 * Même ordre de dépense que `castSpell` : l'emplacement ordinaire d'abord,
 * la réserve de pacte si aucun ordinaire n'est libre à ce niveau.
 */
export function slotLevelsAvailable(params: {
  spellLevel: number;
  /** `sheet.spellcasting.slots`, déjà combiné par `characterSheet()`. */
  slots: Readonly<Record<number, number>>;
  /** `entity_runtime_state.spell_slots_used`, clé = niveau en texte. */
  used: Readonly<Record<string, number>>;
  pact: { count: number; slotLevel: number } | null;
  pactUsed: number;
}): SlotChoice[] {
  if (params.spellLevel <= 0) return [];
  const out: SlotChoice[] = [];
  for (let level = params.spellLevel; level <= 9; level++) {
    const ordinary = (params.slots[level] ?? 0) - (params.used[String(level)] ?? 0);
    if (ordinary > 0) {
      out.push({ level, remaining: ordinary, pool: "slots" });
      continue;
    }
    if (params.pact && params.pact.slotLevel === level && params.pact.count - params.pactUsed > 0) {
      out.push({ level, remaining: params.pact.count - params.pactUsed, pool: "pact" });
    }
  }
  return out;
}

/** Le niveau proposé d'office : le plus bas encore libre ; 0 pour un sort mineur ; sinon le niveau du sort, que le serveur refusera avec sa raison. */
export function defaultSlotLevel(available: readonly SlotChoice[], spellLevel: number): number {
  if (spellLevel <= 0) return 0;
  return available[0]?.level ?? spellLevel;
}

export type SpellCastRefusal = "spell_not_known" | "slot_too_low" | "no_slot_available";

/** Le contrôle fait AVANT tout dé : un refus ne dépense rien et ne coûte pas le tour. */
export function checkSpellCast(params: {
  castable: boolean;
  spellLevel: number;
  slotLevel: number;
  available: readonly SlotChoice[];
}): { ok: true } | { ok: false; reason: SpellCastRefusal } {
  if (!params.castable) return { ok: false, reason: "spell_not_known" };
  if (params.spellLevel <= 0) return { ok: true };
  if (params.slotLevel < params.spellLevel) return { ok: false, reason: "slot_too_low" };
  if (!params.available.some((s) => s.level === params.slotLevel)) return { ok: false, reason: "no_slot_available" };
  return { ok: true };
}
