import { estUneDetection } from "./reveler";
import type { FormulaNode } from "../formula/ast";
import type { EffectNode } from "./triggers";
import type { EffectsBlockData, SpellCastingTime, SpellDuration } from "../schemas/rule-blocks/spellBlocks";
import { imposedConditions } from "../schemas/rule-blocks/spellBlocks";
import type { BudgetKind } from "./actionBudget";
import { appliedEffectIds, type DurableEffect, type TargetFilter } from "../schemas/rule-blocks/effectVocabulary";
import type { ConductOrder } from "./conduite";
import { evaluate } from "../formula/evaluate";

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
 * - `temp_hp` (V3.2-213) : des points de vie temporaires pour le lanceur (Simulacre de vie) ;
 * - `detect` (V3.2-213, V4-112) : le moteur dit ce qu'il révèle à portée (Détection de la magie, du mal et du bien,
 *   du poison et des maladies : `reveler.ts`) ;
 * - `raise` (V4-112, C17) : une créature morte revient à la vie (Retour à la vie : `relever.ts`) ;
 * - `end_effect` (V4-112, C20) : des effets qui durent prennent fin sur la cible (Dissipation de la magie,
 *   Délivrance des malédictions, les Restaurations : `dissiper.ts`) ;
 * - `teleport` (V4-113) : le lanceur se téléporte (Foulée brumeuse, Porte dimensionnelle) ;
 * - `buff` (V4-110) : un effet qui dure posé sur la cible, soi par défaut (Respiration aquatique) ;
 * - `threshold` (V4-151) : ni jet d'attaque ni sauvegarde ; le moteur lit les points de vie de chaque
 *   cible et suit la branche (Mot de pouvoir mortel, étourdissant) ;
 * - `described` (V3.2-213) : aucune conséquence mécanique (Élémentalisme, Réparation) ; le moteur
 *   paie le coût et donne au récit ce que le sort permet, sans rien trancher : la règle est jouée ;
 * - `world` (V4-116, G1 G2 G3) : le monde répond — un objet s'ouvre, se verrouille, se répare (Déblocage,
 *   Verrou magique, Réparation), une illusion se pose (Image silencieuse), le groupe part au loin (Téléportation) ;
 * - `probe` (V5-40) : la cible est lue ou touchée dans son esprit sans jet (voir à travers, un souvenir effacé à coup sûr) ;
 * - `weapon_attack` (V4-195) : le sort est une attaque d'arme, par la caractéristique d'incantation (Coup au but) ;
 *   le solo la joue par le chemin de l'attaque d'arme (`coupAuBut.ts`) ;
 * - `narrative` : rien que le moteur sache jouer — l'emplacement se dépense,
 *   l'effet est laissé au récit, et l'écran le dit.
 */
export type SpellGenre = "weapon_attack" | "attack" | "save" | "heal" | "damage" | "temp_hp" | "detect" | "described" | "teleport" | "buff" | "threshold" | "raise" | "end_effect" | "world" | "probe" | "narrative";

export function spellGenre(effects: EffectsBlockData | undefined): SpellGenre {
  return spellSummary(effects).genre;
}

/**
 * V4-55 — ce que la charge d'effets d'un sort dit d'elle-même, en une lecture :
 * son genre (le premier effet), la sauvegarde, la formule principale (celle
 * d'un échec, ou de la touche), le type de dégâts, les états imposés, le
 * filtre de cible, la sauvegarde répétée. Une seule lecture de la v2 pour
 * l'écran, le solo, la table et les PNJ.
 */
export interface SpellSummary {
  genre: SpellGenre;
  /** `advantageIfFighting` (V4-180) : la cible a l'Avantage si le camp du lanceur la combat (Domination). */
  save: { ability: string; half: boolean; advantageIfFighting?: true; /** V4-195 (Discours captivant) : réussie d'office si on la combat. */ successIfFighting?: true; /** V4-247 (Amis) : réussie d'office si la cible porte cet effet du même lanceur. */ successIfBears?: string } | null;
  formula: FormulaNode | null;
  damageType: string | undefined;
  conditions: string[];
  filter: TargetFilter | null;
  repeatSave: boolean;
  /** Le texte d'un effet seulement décrit (`narrate_hint`). */
  described: string | null;
  /** Les types de dégâts au choix : une variante par type (Orbe chromatique). */
  damageTypeChoices: string[] | null;
  attackRange: "melee" | "ranged" | null;
  /** V4-113 (C11) : la cible poussée ou attirée sur un échec ou une touche (Vague tonnante : 3 m). */
  push: { metres: number; direction: "away" | "toward" } | null;
  /** V4-113 (C12) : la téléportation du lanceur, sa portée, un point vu ou un lieu décrit, ses compagnons. */
  teleport: { range_m: number; to: "seen" | "described"; companions: number } | null;
  /** V4-110 : l'effet qui dure que le sort pose sur sa cible (genre `buff`). */
  buff: DurableEffect | null;
  /** V4-110 : le nombre de cibles au plus, quand la fiche le chiffre (`targets.count` constant) ; 1 sinon. */
  maxTargets: number;
  /** V4-181 : le nombre de cibles quand il croît avec l'emplacement (Forme gazeuse : une de plus par niveau au-delà du 3e) ; lu par `ciblesAuNiveau`. */
  targetCount: FormulaNode | null;
  /** V4-151 : un soin de tous les points de vie (Mot de pouvoir guérisseur), joué par l'exécuteur avec les PV de la cible. */
  healFull: boolean;
  /** V4-118 (H4) : des dégâts à réserve, répartis entre les cibles (genre `damage`). Absent : non. */
  pool?: true;
  /** V4-112 (C16) : ce que révèle un sort de détection. */
  reveal: { what: "magic" | "creatures" | "poison_disease"; creature_types?: string[]; range_m: number } | null;
  /** V4-112 (C17, C20) : l'effet tel que la fiche l'écrit ; résolu au lancer avec les nombres du lanceur. */
  raise: Extract<EffectNode, { action: "raise_dead" }> | null;
  endEffect: Extract<EffectNode, { action: "end_effect" }> | null;
  /** V4-116 (G1, G2, G3) : l'effet sur le monde tel que la fiche l'écrit (objet, illusion, voyage lointain). */
  world: Extract<EffectNode, { action: "object_effect" | "create_illusion" | "travel_far" | "set_trap" | "rewind_round" | "transmute" | "call_weather" }> | null;
  /**
   * V4-114 (C18) : les ordres fixés que le sort peut imposer, un par variante (Injonction : cinq) ;
   * `variant: null`, l'ordre des effets de base. Vide : le sort n'impose aucun ordre fixé.
   */
  orders: { variant: string | null; order: ConductOrder }[];
}

/**
 * V4-181 — le nombre de cibles au plus pour ce niveau d'emplacement : la formule de la fiche (`slot.level`),
 * sinon `maxTargets`. Jamais moins d'une.
 */
export function ciblesAuNiveau(resume: Pick<SpellSummary, "maxTargets" | "targetCount">, slotLevel: number): number {
  if (!resume.targetCount) return resume.maxTargets;
  return Math.max(1, Math.floor(evaluate(resume.targetCount, { "slot.level": slotLevel }, { nextInt: () => 0 }, "average").value));
}

/** V4-114 : l'ordre fixé que pose une liste d'effets (le premier effet qui dure à brique `conduct.order`). */
function ordreDeLaListe(liste: readonly EffectNode[], durables: readonly DurableEffect[]): ConductOrder | null {
  for (const id of appliedEffectIds(liste)) {
    const c = durables.find((d) => d.id === id)?.conduct;
    if (c && "order" in c) return c.order;
  }
  return null;
}

/** V4-114 : les ordres du sort, effets de base puis variantes. */
export function ordresDuSort(effects: EffectsBlockData): SpellSummary["orders"] {
  const base = ordreDeLaListe(effects.effects, effects.durable_effects);
  return [
    ...(base ? [{ variant: null, order: base }] : []),
    ...(effects.variants ?? []).flatMap((v) => {
      const o = ordreDeLaListe(v.effects, effects.durable_effects);
      return o ? [{ variant: v.id, order: o }] : [];
    }),
  ];
}

function pushOf(list: readonly EffectNode[] | undefined): SpellSummary["push"] {
  for (const e of list ?? []) if (e.action === "move" && "forced" in e) return { metres: e.forced.metres, direction: e.forced.direction };
  return null;
}

function amountOf(list: readonly EffectNode[] | undefined): { formula: FormulaNode; type: string | undefined } | null {
  for (const e of list ?? []) {
    if (e.action === "deal_damage") return { formula: e.amount, type: e.damage_type };
    if (e.action === "heal" || e.action === "temp_hp") return { formula: e.amount, type: undefined };
  }
  return null;
}

export function spellSummary(effects: EffectsBlockData | undefined): SpellSummary {
  const first = effects?.effects[0];
  const empty: SpellSummary = { genre: "narrative", save: null, formula: null, damageType: undefined, conditions: [], filter: null, repeatSave: false, described: null, damageTypeChoices: null, attackRange: null, push: null, teleport: null, buff: null, maxTargets: 1, targetCount: null, healFull: false, reveal: null, raise: null, endEffect: null, world: null, orders: [] };
  if (!effects || !first) return empty;
  const conditions = imposedConditions(effects.effects, effects.durable_effects);
  // V4-114 : un JS refait aux dégâts (Domination) n'est pas celui de fin de tour que lisent les lanceurs.
  const repeatSave = effects.durable_effects.some((d) => d.repeat_save !== undefined && d.repeat_save.on === undefined);
  const choix = effects.variants && effects.variants.length > 1 ? effects.variants.map((v) => v.id) : null;
  const compte = effects.targets.count;
  const maxTargets = compte && compte.op === "num" && compte.value >= 1 ? compte.value : 1;
  const targetCount = compte && compte.op !== "num" ? compte : null;
  const common = { conditions, filter: effects.targets.filter ?? null, repeatSave, damageTypeChoices: choix, maxTargets, targetCount, orders: ordresDuSort(effects) };
  switch (first.action) {
    case "attack": {
      const hit = amountOf(first.on_hit);
      // V4-195 (Coup au but) : une attaque faite avec l'arme du lanceur, pas un jet d'attaque de sort.
      if (first.source === "weapon") return { ...empty, ...common, genre: "weapon_attack", formula: hit?.formula ?? null, damageType: hit?.type, attackRange: first.reach };
      return { ...empty, ...common, genre: "attack", formula: hit?.formula ?? null, damageType: hit?.type, attackRange: first.reach, push: pushOf(first.on_hit) };
    }
    case "reveal":
      // V4-197 : les défenses d'une créature visée ne sont pas une détection de sort (une aptitude seulement).
      if (first.what === "defenses") return { ...empty, ...common };
      if (!estUneDetection(first.what)) return { ...empty, ...common, genre: "probe" };
      return { ...empty, ...common, genre: "detect", reveal: { what: first.what, ...(first.creature_types ? { creature_types: first.creature_types } : {}), range_m: first.range_m } };
    case "forget":
    case "age":
      return { ...empty, ...common, genre: "probe" };
    case "raise_dead":
      return { ...empty, ...common, genre: "raise", raise: first };
    case "end_effect":
      return { ...empty, ...common, genre: "end_effect", endEffect: first };
    case "object_effect":
    case "create_illusion":
    case "travel_far":
    case "rewind_round":
    case "transmute":
    case "set_trap":
    case "call_weather":
      return { ...empty, ...common, genre: "world", world: first };
    case "saving_throw": {
      const fail = amountOf(first.on_fail);
      return { ...empty, ...common, genre: "save", save: { ability: first.ability, half: (first.on_pass ?? []).some((e) => e.action === "deal_damage"), ...(first.advantage_if_fighting ? { advantageIfFighting: true as const } : {}), ...(first.success_if_fighting ? { successIfFighting: true as const } : {}), ...(first.success_if_bears ? { successIfBears: first.success_if_bears } : {}) }, formula: fail?.formula ?? null, damageType: fail?.type, push: pushOf(first.on_fail) };
    }
    case "temp_hp":
      return { ...empty, ...common, genre: "temp_hp", formula: first.amount };
    case "heal":
      return { ...empty, ...common, genre: "heal", formula: first.amount, healFull: first.full === true };
    case "hp_threshold":
      return { ...empty, ...common, genre: "threshold" };
    case "deal_damage":
      return { ...empty, ...common, genre: "damage", formula: first.amount, damageType: first.damage_type, ...(first.pool ? { pool: true } : {}) };
    case "narrate_hint":
      return { ...empty, ...common, genre: "described", described: first.text };
    case "apply_effect": {
      const def = effects.durable_effects.find((d) => d.id === first.effect) ?? null;
      return def ? { ...empty, ...common, genre: "buff", buff: def } : { ...empty, ...common };
    }
    case "teleport":
      return { ...empty, ...common, genre: "teleport", teleport: { range_m: first.range_m, to: first.to === "linked_object" ? "described" : (first.to ?? "seen"), companions: first.companions ?? 0 } };
    default:
      return { ...empty, ...common };
  }
}

/**
 * V4-180 — l'issue d'une sauvegarde quand le camp du lanceur combat la cible
 * (Domination) : l'Avantage s'ajoute, un Désavantage l'annule, un échec
 * d'office (un état) reste.
 */
export function issueSiCombattue(issue: "fail" | "advantage" | "disadvantage" | null, siCombattue: "advantage" | "success" = "advantage"): "fail" | "advantage" | "success" | null {
  // V4-195 (Discours captivant) : la réussite d'office l'emporte sur tout.
  if (siCombattue === "success") return "success";
  if (issue === "fail") return "fail";
  if (issue === "disadvantage") return null;
  return "advantage";
}

/** Un soin peut se lancer sur soi ; un effet laissé au récit n'a besoin de personne. Le reste vise quelqu'un. */
export function spellNeedsTarget(genre: SpellGenre): boolean {
  return genre === "attack" || genre === "save" || genre === "damage" || genre === "threshold" || genre === "raise" || genre === "probe";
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

/**
 * V3.2-97 — ce que le sort prend dans un round, d'après le temps
 * d'incantation de sa fiche (« 1 bonus action », « 1 réaction, … »). Une
 * minute ou plus (`long`) ne tient pas dans un round. Un texte illisible
 * compte comme une action : jamais un coût deviné plus court que la règle.
 */
export type SpellCost = Extract<BudgetKind, "action" | "bonus" | "reaction"> | "long";

export function castingCost(castingTime: SpellCastingTime): SpellCost {
  switch (castingTime.unit) {
    case "bonus_action":
      return "bonus";
    case "reaction":
      return "reaction";
    case "minute":
    case "hour":
      return "long";
    default:
      return "action";
  }
}


/** Règles 2024 : touché en se concentrant, jet de Constitution DD 10 ou la moitié des dégâts si c'est plus, au plus 30. */
export function concentrationSaveDc(damage: number): number {
  return Math.min(30, Math.max(10, Math.floor(damage / 2)));
}

/**
 * V3.2-97 — le jet de Constitution d'un personnage concentré quand un coup le
 * touche : d20 + son modificateur de sauvegarde, contre `concentrationSaveDc`.
 * Une sauvegarde : ni le 20 ni le 1 ne décident seuls. L'avantage de la fiche
 * (Mage de guerre) garde le meilleur dé, le désavantage le pire.
 */
export function concentrationCheck(
  params: { damage: number; mod: number; rollState: "advantage" | "disadvantage" | "normal"; /** V4-197 (Dragon) : le d20 compte au moins cette valeur. */ plancher?: number },
  rng: { nextInt(max: number): number }
): { dc: number; natural: number; total: number; kept: boolean } {
  const dc = concentrationSaveDc(params.damage);
  const first = rng.nextInt(20) + 1;
  const second = params.rollState === "normal" ? first : rng.nextInt(20) + 1;
  const tire = params.rollState === "advantage" ? Math.max(first, second) : params.rollState === "disadvantage" ? Math.min(first, second) : first;
  const natural = Math.max(tire, params.plancher ?? 0);
  const total = natural + params.mod;
  return { dc, natural, total, kept: total >= dc };
}

/**
 * V3.2-118 — la durée d'un sort (« Concentration, up to 1 minute ») en
 * rounds de six secondes : 1 minute = 10 rounds. Instantané, jusqu'à
 * dissipation ou illisible : `null`, pas de durée chiffrée (l'effet ne tombe
 * alors qu'avec la concentration ou par sa propre règle).
 */
export function spellDurationRounds(duration: SpellDuration): number | null {
  switch (duration.unit) {
    case "round":
      return duration.amount;
    case "minute":
      return duration.amount * 10;
    case "hour":
      return duration.amount * 600;
    case "day":
      return duration.amount * 14400;
    default:
      return null;
  }
}

/**
 * V4-247 (Amis) — les cibles qui réussissent d'office parce qu'elles portent déjà l'effet `effectId` posé par ce
 * lanceur (le souvenir du sort, qui dure 24 heures). Fonction pure : l'appelant a lu leurs effets.
 */
export function ciblesQuiSeSouviennent(
  effets: readonly { bearer: string; effectId: string; source: string }[],
  p: { effectId: string; lanceur: string; cibles: readonly string[] },
): Set<string> {
  return new Set(p.cibles.filter((c) => effets.some((e) => e.bearer === c && e.effectId === p.effectId && e.source === p.lanceur)));
}
