import { distance, type Point } from "./geometry";
import { wieldingAllows } from "../schemas/rule-blocks/primitives";
import { ONCE_DELUGE } from "./moine";
import { z } from "zod";
import type { Rng } from "../dice/rng";
import { evaluate } from "../formula/evaluate";
import type { FormulaNode } from "../formula/ast";
import type { Activation, RollOperation, RollTrigger } from "../schemas/rule-blocks/playable";
import { requirementMet } from "./activation";
import { perceptionConditions } from "./perception";
import { attackVerdict } from "./targeting";
import { budgetForTurn, zTurnBudget } from "./turnBudget";
import { doubleDiceCounts } from "../formula/doubleDice";
import { portEffet, type TriggerContext, type TriggerZone } from "./triggers";

/**
 * V3.1-159 (ADR 0075) — intervenir sur un jet, en fonctions PURES.
 *
 * Un jet arrêté à un point de décision (`PendingRoll`) : le d20 est connu,
 * l'issue se calcule, rien n'est encore appliqué. `eligibleReactions` dit qui
 * PEUT réagir (déclencheur, `requires`, ressources, réaction libre, limite) ;
 * `applyRollOperations` applique les réponses, dans l'ordre reçu, et l'issue
 * est refaite par les règles existantes (`attackVerdict`, total contre DD).
 * Les dés passent par le `Rng` injecté : jamais un modèle (règle absolue 8).
 * La portée n'est pas vérifiée ici : là où il y a des zones (solo), l'appelant
 * filtre ; ailleurs elle attend les distances réelles (V3.1-137).
 */

export type PendingRollKind = "attack" | "save" | "check" | "damage";

export interface PendingRoll {
  kind: PendingRollKind;
  /** Celui qui a lancé le jet (l'attaquant, celui qui sauvegarde ou teste). */
  roller: string;
  /** La créature attaquée (attaque, dégâts) ; `null` sinon. */
  target: string | null;
  /** Le d20 gardé ; `null` pour des dégâts. */
  natural: number | null;
  /** Le total (d20 et modificateurs) ; pour des dégâts, recalculé depuis `damage`. */
  total: number;
  /** Plage de critique de l'attaquant (19 au Champion). */
  critRange: number;
  ac: number | null;
  dc: number | null;
  /** Bonus de CA contre ce jet seulement (Bouclier). */
  acBonus: number;
  /**
   * Dégâts : la somme lancée, puis le facteur (Esquive instinctive : ½), arrondi à l'inférieur.
   * `weaponDice` : les dés de l'arme seuls (doublés au critique) et leur somme, quand le jet vient d'une arme
   * à formule simple (`1d8`) ; Sauvagerie martiale les relance. Absent : un sort, une formule composée, un monstre.
   */
  damage: {
    base: number;
    multiplier: number;
    weaponDice?: { count: number; faces: number; sum: number; min?: number };
    /**
     * V4-146 : les dégâts ajoutés par une réaction dans leur propre type (le radiant du Châtiment divin), gardés à
     * part de la somme pour que les défenses de la cible les lisent selon leur type. Le facteur s'y applique aussi.
     */
    ajouts?: { damageType: string; amount: number }[];
    /** V4-197 (Frappes élémentaires) : la somme convertie dans ce type (`convert_damage`) ; les dégâts sans type ajoutés ensuite y vont. */
    converti?: string;
    /** V4-197 (Égide projetée) : le réservoir d'un acteur qui prend ces dégâts à la place de la cible (`reservoir_takes`). */
    prisPar?: { who: string; key: string };
  } | null;
  /** V3.1-207 : les bonus de sauvegarde de l'auteur du jet, quand une réaction lui en impose une (`attacker_save`). Absent : +0. */
  rollerSaves?: Partial<Record<"str" | "dex" | "con" | "int" | "wis" | "cha", number>>;
  /** V4-197 (Coup meurtrier) : les bonus de sauvegarde de la cible, quand une réaction lui en impose une (`target_save`). Absent : +0. */
  targetSaves?: Partial<Record<"str" | "dex" | "con" | "int" | "wis" | "cha", number>>;
  /** V4-197 (Assassin) : le jet a lieu au premier round d'un combat ; absent : inconnu, et une opération « au premier round » ne joue pas. */
  firstRound?: boolean;
  /** V3.1-207 : l'attaque rate quoi qu'en dise le dé (sauvegarde de l'assaillant ratée). */
  forcedMiss?: boolean;
  /**
   * V4-197 (Éclat protecteur) : le d20 a été lancé avec Avantage ou Désavantage. Absent : un seul d20, ou le site qui
   * fabrique le jet ne le dit pas encore ; le Désavantage imposé ajoute alors un d20, le plus bas gardé.
   */
  advantage?: "advantage" | "disadvantage";
  /** V4-133 (Visée infaillible) : l'attaque touche quoi qu'en dise le dé, CA inconnue ; connue, le total y monte aussi. */
  forcedHit?: boolean;
  /** V3.1-171 (ADR 0077) : les propriétés de l'arme du jet (attaque, dégâts) ; absent : arme inconnue ou sans arme. */
  weaponProperties?: string[];
  /** V3.2-269 : un test qui emploie une maîtrise de compétence ou d'outil (Savoir-faire) ; absent : non. */
  proficient?: boolean;
  /** V4-197 (Présence imposante) : la compétence du test (`persuasion`) ; absent : inconnue, ou un test de caractéristique. */
  skill?: string;
  /** V4-70 (Botte tactique) : la botte qui remplace celle de l'arme pour cette attaque ; absent : celle de l'arme. */
  masteryOverride?: "push" | "sap" | "slow";
  /**
   * V4-125 (Attaque sournoise) : l'attaque avait l'avantage, ou un allié de son
   * auteur était au contact de la cible, sans désavantage. Absent : inconnu (on ne refuse pas).
   */
  edge?: boolean;
  /**
   * V4-145 (Contre-charme) : une sauvegarde, les états qu'impose l'effet en cas d'échec (`charmed`, `frightened`…).
   * Absent : inconnu, et une réaction « contre un état » n'est pas proposée.
   */
  conditions?: string[];
  /** V4-146 : des dégâts d'un coup critique ; les dés ajoutés par une réaction sont doublés (Châtiment divin, Attaque sournoise). */
  critical?: boolean;
  /** V4-146 : le type de la créature visée (« undead »), quand une réaction en dépend ; absent ou `null` : inconnu. */
  targetCreatureType?: string | null;
  /** V4-173 (Pourfendeur de colosses) : la cible est sous son maximum de PV ; absent : inconnu (on ne refuse pas). */
  targetWounded?: boolean;
  /**
   * V4-172 (Déviation d'assaut) : le type des dégâts du jet (`slashing`) ; absent : inconnu, et une réaction qui filtre le type reste proposée.
   * V4-173 (Défense du chasseur supérieure) : il choisit aussi la variante d'une réaction selon le type.
   */
  damageType?: string | null;
  /** V4-197 (Fente) : le dernier pas de l'auteur lui a donné l'élan (`elanDuDernierPas`), lu seulement si une réaction en dépend. */
  elan?: boolean;
  /**
   * V4-173 : des dégâts qui ne viennent pas d'une attaque (sort à sauvegarde, souffle) ; `false` seulement.
   * Une réaction « contre une attaque » (Esquive instinctive) ne s'y offre pas ; une réaction aux dégâts subis, si.
   */
  fromAttack?: false;
  /** V4-138 : la cible est le familier de ce réacteur (sa clé) : l'Engagement du maître des chaînes lui donne la Résistance. */
  targetFamiliarOf?: string;
}

export type RollOutcome = "hit" | "miss" | "success" | "failure";

/** L'issue du jet, refaite par les règles existantes ; `null` si elle ne se sait pas (pas de CA, pas de DD, des dégâts). */
export function outcomeOf(roll: PendingRoll): RollOutcome | null {
  if (roll.kind === "attack") {
    if (roll.forcedMiss) return "miss";
    if (roll.forcedHit) return "hit";
    const natural = roll.natural ?? 0;
    const v = attackVerdict({ total: roll.total, isCritical: natural >= roll.critRange, isCriticalFail: natural === 1 }, roll.ac === null ? null : roll.ac + roll.acBonus);
    return v;
  }
  if (roll.kind === "damage" || roll.dc === null) return null;
  return roll.total >= roll.dc ? "success" : "failure";
}

// --- le compte (combat) --------------------------------------------------------

/** Stocké sur `combat_participants.turn_usage` (V3.1-160). */
export const zTurnUsage = z.object({
  /** `"<round>:<turn_index>"` de la dernière réaction dépensée ; elle revient au début du tour suivant du participant. */
  reaction_at: z.string().nullable(),
  /** `"<règle>:<activation>"` → `"<round>:<turn_index>"` du dernier usage. */
  once: z.record(z.string(), z.string()),
  /** V3.1-164 (ADR 0076) : le budget du dernier tour du participant (`turnBudget.ts`). */
  budget: zTurnBudget.optional(),
});
export type TurnUsage = z.infer<typeof zTurnUsage>;

export const EMPTY_TURN_USAGE: TurnUsage = { reaction_at: null, once: {} };

/** Le compte de tour lu d'une ligne de combat (`turn_usage`, JSON) ; illisible ou absent : le compte vide. */
export function turnUsageOf(value: unknown): TurnUsage {
  const lu = zTurnUsage.safeParse(value);
  return lu.success ? lu.data : EMPTY_TURN_USAGE;
}

export function turnStamp(round: number, turnIndex: number): string {
  return `${round}:${turnIndex}`;
}

export function limitKey(ruleKey: string, activationId: string): string {
  // V4-197 (Implacable) : un groupe partagé entre plusieurs règles (`@nom`) ne dépend pas de la règle.
  if (activationId.startsWith("@")) return activationId;
  return `${ruleKey}:${activationId}`;
}

/** V4-197 (Frappes effroyables) : une limite par cible (`per_target`) se compte sous la clé suivie de la cible du jet. */
export function limiteDuJet(cle: string, limite: { per_target?: true }, cible: string | null): string {
  return limite.per_target && cible ? `${cle}>${cible}` : cle;
}

/** La limite tient-elle encore ? `stamp` null : hors combat, rien n'est compté. Partagée par les réactions et, depuis Fougue, par les activations au clic. */
export function limitAllows(usage: TurnUsage, key: string, per: "turn" | "round", stamp: string | null): boolean {
  if (stamp === null) return true;
  const last = usage.once[key];
  if (last === undefined) return true;
  if (per === "turn") return last !== stamp;
  return last.split(":")[0] !== stamp.split(":")[0];
}

/** Note un usage : la date de la réaction dépensée, et celle de l'usage limité. Hors combat (stamp null), rien. */
export function recordUse(usage: TurnUsage, p: { key: string | null; reaction: boolean; stamp: string | null }): TurnUsage {
  if (p.stamp === null) return usage;
  return {
    // Le reste du compte (le budget du tour, V3.1-164) est gardé tel quel.
    ...usage,
    reaction_at: p.reaction ? p.stamp : usage.reaction_at,
    once: p.key ? { ...usage.once, [p.key]: p.stamp } : usage.once,
  };
}

function parseStamp(stamp: string): [number, number] {
  const [r, t] = stamp.split(":").map(Number);
  return [r, t];
}

/**
 * La réaction est-elle revenue ? Elle revient au début du prochain tour du
 * participant (`ownTurnIndex`) ; s'il n'a pas de place dans l'ordre, au round
 * suivant. Calculé, jamais remis à zéro par une écriture : le passage de tour
 * et son annulation n'ont rien à faire.
 */
export function reactionAvailable(usage: TurnUsage, stamp: string | null, ownTurnIndex: number | null): boolean {
  if (stamp === null || usage.reaction_at === null) return true;
  const [r, t] = parseStamp(usage.reaction_at);
  const [R, T] = parseStamp(stamp);
  const own = ownTurnIndex ?? 0;
  const back: [number, number] = ownTurnIndex !== null && own > t ? [r, own] : [r + 1, own];
  return R > back[0] || (R === back[0] && T >= back[1]);
}

// --- qui peut réagir -----------------------------------------------------------

export interface ReactionCandidate {
  actorId: string;
  /** La fiche de règle qui porte l'activation. */
  ruleKey: string;
  activation: Activation;
  /** Ressources calculées du personnage, et usages consommés. */
  resources: readonly { key: string; max: number }[];
  used: Readonly<Record<string, number>>;
  usage: TurnUsage;
  /** Sa place dans l'ordre du combat (`turn_index`) ; `null` hors de l'ordre. */
  ownTurnIndex: number | null;
  /**
   * V4-146 : un sort de réaction, l'emplacement qu'il dépenserait. Un sort qui gagne à monter en niveau (Châtiment
   * divin) est proposé une fois par niveau d'emplacement libre : la personne choisit lequel dépenser.
   */
  slotLevel?: number;
}

export interface EligibleReaction {
  actorId: string;
  ruleKey: string;
  activationId: string;
  automatic: boolean;
  /** Se paie sur la réaction du round. */
  reaction: boolean;
  /** V4-146 : se paie sur l'action Bonus du tour (Châtiment divin). */
  bonus: boolean;
  /** La clé du compte « une fois par tour », s'il y a une limite. */
  limitKey: string | null;
  /** V4-197 (Fureur divine) : la première touche du tour seulement ; la limite se compte dès l'offre, prise ou non. */
  premiereTouche?: true;
  /** V4-146 : l'emplacement que ce sort de réaction dépenserait (voir `ReactionCandidate.slotLevel`). */
  slotLevel?: number;
  /** Le moteur sait-il que la réaction changerait l'issue ? `null` : un dé décidera. */
  changesOutcome: boolean | null;
  range: RollTrigger["range"] | null;
}

function rollMatches(trigger: RollTrigger, kind: PendingRollKind): boolean {
  if (trigger.roll === "d20") return kind !== "damage";
  return trigger.roll === kind;
}

function subjectMatches(trigger: RollTrigger, roll: PendingRoll, actorId: string, teams: Readonly<Record<string, string>>): boolean {
  const mine = teams[actorId];
  const theirs = teams[roll.roller];
  switch (trigger.subject) {
    case "self":
      return roll.roller === actorId;
    case "attack_against_self":
      return (roll.kind === "attack" || (roll.kind === "damage" && roll.fromAttack !== false)) && roll.target === actorId;
    case "damage_against_self":
      return roll.kind === "damage" && roll.target === actorId;
    case "damage_against_familiar":
      return roll.kind === "damage" && roll.targetFamiliarOf === actorId;
    case "damage_against_ally":
      return roll.kind === "damage" && roll.target !== null && (roll.target === actorId || (mine !== undefined && teams[roll.target] === mine));
    case "ally":
      return roll.roller !== actorId && mine !== undefined && mine === theirs;
    case "enemy":
      return mine !== undefined && theirs !== undefined && mine !== theirs;
    case "any":
      return true;
    case "other":
      return roll.roller !== actorId;
  }
}

function momentMatches(trigger: RollTrigger, roll: PendingRoll): boolean {
  const outcome = outcomeOf(roll);
  switch (trigger.when) {
    case "rolled":
      return true;
    case "hit":
      return outcome === "hit";
    case "failed":
      return outcome === "miss" || outcome === "failure";
    case "succeeded":
      return outcome === "hit" || outcome === "success";
    case "natural":
      if (roll.natural === null) return false;
      return trigger.natural_at_most !== undefined ? roll.natural <= trigger.natural_at_most : roll.natural === trigger.natural;
    // Athlète accompli : un critique selon la plage de l'attaquant (19 au Champion) ; une attaque ratée d'office n'en est pas un.
    case "critical":
      return roll.kind === "attack" && roll.natural !== null && roll.natural >= roll.critRange && roll.forcedMiss !== true;
  }
}

/**
 * V4-125 — celui qui réagit voit-il l'auteur du jet ? Non s'il est Aveuglé, ou
 * si l'auteur est Invisible ou Caché (clés du moteur ou noms français, `perceptionConditions`).
 * L'auteur absent du contexte : rien ne dit le contraire, oui.
 */
/** V4-125 (Esquive instinctive) ; V4-197 (Fascination détournée) : « une créature que vous voyez » — ni Aveuglé, ni face à un Invisible ou un Caché. */
export function voitLAuteur(ctx: TriggerContext, reacteur: string, auteur: string): boolean {
  const de = (id: string) => perceptionConditions(ctx.actors[id]?.conditions ?? []);
  if (de(reacteur).includes("blinded")) return false;
  const lui = de(auteur);
  return !lui.includes("invisible") && !lui.includes("hidden");
}

/** Une formule qui ne s'évalue pas rend son erreur (jamais avalée) : l'appelant décide. */
function amount(node: FormulaNode, numbers: Readonly<Record<string, number>>, rng: Rng): number | Error {
  try {
    return evaluate(node, numbers, rng, "roll").value;
  } catch (err) {
    return err instanceof Error ? err : new Error(String(err));
  }
}

/**
 * V3.1-216 — la portée quand il n'y a pas de plan (le solo) : les trois zones
 * abstraites de la scène (V3-A4) placées sur un axe, en mètres. Deux acteurs
 * de la MÊME zone sont à distance nulle — c'est le sens d'une zone : on s'y
 * atteint sans se déplacer ; d'une zone à l'autre, la différence fait la
 * distance (contact → proche : 9 m ; proche → loin : 21 m).
 *
 * Grossier et assumé, comme l'horloge du tour : il n'y a pas de grille
 * (spec §6). Les distances réelles viendront avec V3.1-137.
 */
const ZONE_METRES: Record<TriggerZone, number> = { engaged: 0, near: 9, far: 30 };

export function zonePoint(zone: TriggerZone): Point {
  return { x: ZONE_METRES[zone], y: 0 };
}

/** Sans l'une des deux positions, la portée n'est pas vérifiable : on laisse passer (le MJ tranche). */
function withinRange(a: Point | undefined, b: Point | undefined, metres: number): boolean {
  return !a || !b || distance(a, b) <= metres + 1e-9;
}

function canPay(c: ReactionCandidate, numbers: Readonly<Record<string, number>>, rng: Rng): boolean {
  const total: Record<string, number> = {};
  for (const r of c.activation.cost.resources) {
    const a = amount(r.amount, numbers, rng);
    // Un coût illisible ne se paie pas : la réaction n'est pas proposée (le clic sur la fiche, lui, dit l'erreur).
    if (a instanceof Error) return false;
    total[r.key] = (total[r.key] ?? 0) + a;
  }
  return Object.entries(total).every(([key, a]) => (c.used[key] ?? 0) + a <= (c.resources.find((r) => r.key === key)?.max ?? 0));
}

/** V4-146 : le candidat d'une réaction éligible (même acteur, même règle, même activation, même emplacement). */
export function memeCandidat(c: ReactionCandidate, e: Pick<EligibleReaction, "actorId" | "ruleKey" | "activationId" | "slotLevel">): boolean {
  return c.actorId === e.actorId && c.ruleKey === e.ruleKey && c.activation.id === e.activationId && (c.slotLevel ?? 0) === (e.slotLevel ?? 0);
}

/** V4-146 : la clé des nombres d'une réaction : ceux d'un sort lu à un emplacement donné portent son `slot.level`. */
export function cleDesNombres(ruleKey: string, slotLevel?: number): string {
  return slotLevel ? `${ruleKey}@${slotLevel}` : ruleKey;
}

export function eligibleReactions(p: {
  roll: PendingRoll;
  candidates: readonly ReactionCandidate[];
  ctx: TriggerContext;
  /** Camp de chaque acteur : même camp = allié. */
  teams: Readonly<Record<string, string>>;
  /** `turnStamp` du tour en cours ; `null` hors combat. */
  stamp: string | null;
  rng: Rng;
  /**
   * V3.1-169 (ADR 0077) : les positions sur le plan, par acteur. Une réaction
   * à portée (`trigger.range`) se mesure de celui qui réagit à celui qui a
   * lancé le jet ; sans l'une des deux positions, elle reste proposée.
   */
  positions?: Readonly<Record<string, Point>>;
}): { automatic: EligibleReaction[]; choices: EligibleReaction[] } {
  const automatic: EligibleReaction[] = [];
  const choices: EligibleReaction[] = [];
  const seen = new Set<string>();
  for (const c of p.candidates) {
    const t = c.activation.trigger;
    // V3.1-205 : un déclencheur « après un sort » n'ouvre pas de fenêtre de jet.
    if (!t || t.on !== "roll") continue;
    const id = `${c.actorId}|${c.ruleKey}|${c.activation.id}|${c.slotLevel ?? ""}`;
    if (seen.has(id)) continue;
    if (!rollMatches(t, p.roll.kind) || !subjectMatches(t, p.roll, c.actorId, p.teams) || !momentMatches(t, p.roll)) continue;
    if (t.proficient && p.roll.proficient !== true) continue;
    // V4-197 : une compétence nommée ; un test dont la compétence est inconnue garde la réaction (le joueur tranche).
    if (t.skills && p.roll.skill !== undefined && !t.skills.includes(p.roll.skill)) continue;
    // V4-125 : Attaque sournoise ; Esquive instinctive ne vise qu'un assaillant vu.
    if (t.edge && p.roll.edge === false) continue;
    // V4-173 : Pourfendeur de colosses, seulement contre une cible déjà blessée.
    if (t.target_wounded && p.roll.targetWounded === false) continue;
    // V4-197 (Fente) : seulement après un élan que le jet a vérifié.
    if (t.last_move_into_contact && p.roll.elan !== true) continue;
    // V4-197 (Frappe psionique) : seulement les dégâts d'une arme ; un jet sans arme connue (un sort) n'en ouvre pas.
    if (t.weapon_only && p.roll.weaponProperties === undefined) continue;
    // V4-197 (Équilibre restauré) : seulement un d20 lancé avec l'Avantage ou le Désavantage.
    if (t.advantage_state && p.roll.advantage !== "advantage" && p.roll.advantage !== "disadvantage") continue;
    // V4-197 (Déluge de soins et de meurtrissure) : seulement le Déluge de coups ouvert ce tour (sa dernière frappe comprise).
    if (t.during_flurry && !(p.stamp !== null && (c.usage.once[ONCE_DELUGE] ?? "").startsWith(`${p.stamp}|`))) continue;
    // V4-173 : une réaction dont les variantes vont selon le type des dégâts n'est offerte que si l'une d'elles y répond.
    const parType = (c.activation.variants ?? []).filter((v) => v.damage_type !== undefined);
    if (parType.length > 0 && p.roll.damageType != null && varianteSelonLesDegats(c.activation, p.roll.damageType) === null) continue;
    if (t.sees_roller && !voitLAuteur(p.ctx, c.actorId, p.roll.roller)) continue;
    // V4-197 (Esprit de la vengeance) : seulement le jet d'une créature qui porte l'effet posé par celui qui réagit.
    if (t.roller_bears_effect && !portEffet(p.ctx.actors[p.roll.roller] ?? {}, t.roller_bears_effect, c.actorId)) continue;
    // V4-197 (Attaque feinte) : seulement contre une cible qui porte l'effet posé par celui qui réagit.
    if (t.target_bears_effect && !(p.roll.target !== null && portEffet(p.ctx.actors[p.roll.target] ?? {}, t.target_bears_effect, c.actorId))) continue;
    // V4-145 : Contre-charme, seulement contre un effet qui charme ou effraie, et quand le jet le sait.
    if (t.against_conditions && !(p.roll.conditions ?? []).some((c) => t.against_conditions!.includes(c))) continue;
    // V4-172 : Déviation d'assaut, seulement contre des dégâts contondants, perforants ou tranchants, quand le jet le sait.
    if (t.damage_types && p.roll.damageType && !t.damage_types.includes(p.roll.damageType.toLowerCase())) continue;
    if (c.activation.when?.wielding !== undefined && !wieldingAllows(c.activation.when.wielding, p.roll.weaponProperties)) continue;
    // Relancer les dés de l'arme n'a de sens que si le jet les connaît : sinon, ni proposée ni comptée (Sauvagerie martiale sur un sort).
    if ((c.activation.roll_operations ?? []).some((o) => o.op === "reroll_weapon_dice") && !p.roll.damage?.weaponDice) continue;
    // V4-197 (Champ protecteur, Frappe psionique) : des dégâts contre un allié, ou `range_to_target`, se mesurent jusqu'à la cible.
    const mesure = t.subject === "damage_against_ally" || t.range_to_target ? p.roll.target : p.roll.roller;
    if (t.range && !withinRange(p.positions?.[c.actorId], mesure !== null ? p.positions?.[mesure] : undefined, t.range.value)) continue;
    const numbers = p.ctx.actors[c.actorId]?.numbers ?? {};
    if (!requirementMet(c.activation, p.ctx, c.actorId, p.rng)) continue;
    const reaction = c.activation.cost.action === "reaction";
    // Hors combat (stamp null), la réaction n'est pas comptée : il n'y a pas de round.
    if (reaction && !reactionAvailable(c.usage, p.stamp, c.ownTurnIndex)) continue;
    // V4-146 : une réaction qui coûte l'action Bonus (Châtiment divin) ne se propose plus quand elle est dépensée ce tour.
    const bonus = c.activation.cost.action === "bonus";
    if (bonus && p.stamp !== null && c.usage.budget && budgetForTurn(c.usage.budget, p.stamp).bonus <= 0) continue;
    const key = c.activation.limit ? limiteDuJet(limitKey(c.ruleKey, c.activation.limit.group ?? c.activation.id), c.activation.limit, p.roll.target) : null;
    if (key && c.activation.limit && !limitAllows(c.usage, key, c.activation.limit.per, p.stamp)) continue;
    if (!canPay(c, numbers, p.rng)) continue;
    seen.add(id);
    const e: EligibleReaction = {
      actorId: c.actorId,
      ruleKey: c.ruleKey,
      activationId: c.activation.id,
      automatic: t.automatic === true,
      reaction,
      bonus,
      limitKey: key,
      ...(t.first_hit && key ? { premiereTouche: true as const } : {}),
      ...(c.slotLevel ? { slotLevel: c.slotLevel } : {}),
      changesOutcome: wouldChangeOutcome(p.roll, c.activation.roll_operations ?? [], numbers),
      range: t.range ?? null,
    };
    (e.automatic ? automatic : choices).push(e);
  }
  // V3.2-269 : un plancher du d20 passe après les autres automatiques — Chance relance le 1 d'abord, le plancher vaut pour le dé gardé.
  const plancher = (e: EligibleReaction) => (p.candidates.find((c) => memeCandidat(c, e))?.activation.roll_operations ?? []).some((o) => o.op === "floor_natural");
  automatic.sort((a, b) => Number(plancher(a)) - Number(plancher(b)));
  return { automatic, choices };
}

// --- ce que la réaction fait au jet ----------------------------------------------

export interface ReactionApplication {
  actorId: string;
  operations: readonly RollOperation[];
  /** Les nombres de celui qui réagit (`class.level`, `ability.cha`…). */
  numbers: Readonly<Record<string, number>>;
}

export interface OperationStep {
  actorId: string;
  op: RollOperation["op"];
  /** Ce que l'opération a changé : dés lancés, nouveau d20, bonus. */
  value: number;
  dice: number[];
}

function rollDie(faces: number, rng: Rng): number {
  return rng.nextInt(faces) + 1;
}

function withDamageTotal(roll: PendingRoll): PendingRoll {
  if (!roll.damage) return roll;
  const parts = partsDesDegats(roll);
  return { ...roll, total: parts.base + parts.extras.reduce((s, x) => s + x.total, 0) };
}

/**
 * V4-146 : les dégâts d'un jet, en parts : la somme dans le type du jet, puis chaque ajout typé (Châtiment divin),
 * chacun multiplié par le facteur (Esquive instinctive : ½) et arrondi à l'inférieur. Sans dégâts : le total seul.
 */
export function partsDesDegats(roll: Pick<PendingRoll, "damage" | "total">): { base: number; extras: { damageType: string; total: number }[] } {
  if (!roll.damage) return { base: roll.total, extras: [] };
  const m = roll.damage.multiplier;
  return {
    base: Math.floor(roll.damage.base * m),
    extras: (roll.damage.ajouts ?? []).map((x) => ({ damageType: x.damageType, total: Math.floor(x.amount * m) })),
  };
}

/** Des dégâts ajoutés à ceux de ce type déjà à part, ou une part neuve à la fin. */
function ajouterAuType(ajouts: readonly { damageType: string; amount: number }[], damageType: string, amount: number): { damageType: string; amount: number }[] {
  return ajouts.some((x) => x.damageType === damageType)
    ? ajouts.map((x) => (x.damageType === damageType ? { ...x, amount: x.amount + amount } : x))
    : [...ajouts, { damageType, amount }];
}

/** Applique les réponses dans l'ordre donné (auteur, cible, autres : l'appelant ordonne). */
export function applyRollOperations(start: PendingRoll, applications: readonly ReactionApplication[], rng: Rng): { roll: PendingRoll; steps: OperationStep[] } {
  let roll = { ...start, damage: start.damage ? { ...start.damage } : null };
  const steps: OperationStep[] = [];
  for (const a of applications) {
    for (const op of a.operations) {
      switch (op.op) {
        case "add_die": {
          const count = Math.max(0, Math.trunc(evaluate(op.count, a.numbers, rng, "roll").value));
          const faces = Math.max(1, Math.trunc(evaluate(op.faces, a.numbers, rng, "roll").value));
          const dice = Array.from({ length: count }, () => rollDie(faces, rng));
          const value = op.sign * dice.reduce((x, y) => x + y, 0);
          roll = roll.damage ? withDamageTotal({ ...roll, damage: { ...roll.damage, base: roll.damage.base + value } }) : { ...roll, total: roll.total + value };
          steps.push({ actorId: a.actorId, op: op.op, value, dice });
          break;
        }
        case "reroll": {
          if (roll.natural === null) break;
          // V4-145 : avec l'Avantage, deux d20 et le meilleur gardé (Contre-charme).
          const dice = op.advantage ? [rollDie(20, rng), rollDie(20, rng)] : [rollDie(20, rng)];
          const d = Math.max(...dice);
          const bonus = op.bonus ? evaluate(op.bonus, a.numbers, rng, "roll").value : 0;
          roll = { ...roll, total: roll.total - roll.natural + d + bonus, natural: d };
          steps.push({ actorId: a.actorId, op: op.op, value: d + bonus, dice });
          break;
        }
        case "impose_disadvantage": {
          // V4-197 : un second d20, le plus bas gardé. Déjà au Désavantage : rien ne change. À l'Avantage, les deux
          // s'annulent : un seul d20 compte, et un d20 neuf vaut exactement un jet simple (le dé écarté n'est pas gardé).
          if (roll.natural === null) break;
          if (roll.advantage === "disadvantage") {
            steps.push({ actorId: a.actorId, op: op.op, value: roll.natural, dice: [] });
            break;
          }
          if (roll.advantage === "advantage") {
            const seul = rollDie(20, rng);
            const sansAvantage: PendingRoll = { ...roll, total: roll.total - roll.natural + seul, natural: seul };
            delete sansAvantage.advantage;
            roll = sansAvantage;
            steps.push({ actorId: a.actorId, op: op.op, value: seul, dice: [seul] });
            break;
          }
          const d = rollDie(20, rng);
          if (d < roll.natural) roll = { ...roll, total: roll.total - roll.natural + d, natural: d };
          steps.push({ actorId: a.actorId, op: op.op, value: roll.natural ?? d, dice: [d] });
          break;
        }
        case "grant_advantage": {
          // V4-197 (Marée du chaos) : un second d20, le plus haut gardé. Au Désavantage, un d20 neuf compte seul.
          if (roll.natural === null || roll.advantage === "advantage") break;
          if (roll.advantage === "disadvantage") {
            const seul = rollDie(20, rng);
            const simple: PendingRoll = { ...roll, total: roll.total - roll.natural + seul, natural: seul };
            delete simple.advantage;
            roll = simple;
            steps.push({ actorId: a.actorId, op: op.op, value: seul, dice: [seul] });
            break;
          }
          const d = rollDie(20, rng);
          roll = d > roll.natural ? { ...roll, total: roll.total - roll.natural + d, natural: d, advantage: "advantage" } : { ...roll, advantage: "advantage" };
          steps.push({ actorId: a.actorId, op: op.op, value: roll.natural ?? d, dice: [d] });
          break;
        }
        case "straight": {
          // V4-197 (Équilibre restauré) : l'Avantage ou le Désavantage tombe ; un d20 neuf vaut exactement un jet simple.
          if (roll.natural === null || (roll.advantage !== "advantage" && roll.advantage !== "disadvantage")) break;
          const seul = rollDie(20, rng);
          const simple: PendingRoll = { ...roll, total: roll.total - roll.natural + seul, natural: seul };
          delete simple.advantage;
          roll = simple;
          steps.push({ actorId: a.actorId, op: op.op, value: seul, dice: [seul] });
          break;
        }
        case "set_natural": {
          if (roll.natural === null) break;
          roll = { ...roll, total: roll.total - roll.natural + op.value, natural: op.value };
          steps.push({ actorId: a.actorId, op: op.op, value: op.value, dice: [] });
          break;
        }
        case "replace_natural": {
          // V4-197 (Présage) : le d20 remplacé par le dé noté (entre 1 et 20) ; un dé absent (0) ne change rien.
          if (roll.natural === null) break;
          const value = Math.trunc(evaluate(op.value, a.numbers, rng, "roll").value);
          if (value < 1 || value > 20) break;
          roll = { ...roll, total: roll.total - roll.natural + value, natural: value };
          steps.push({ actorId: a.actorId, op: op.op, value, dice: [] });
          break;
        }
        case "floor_natural": {
          // Jamais plus bas : appliqué à un dé déjà relancé plus haut (Chance), il le laisse tel quel.
          if (roll.natural === null || roll.natural >= op.value) break;
          roll = { ...roll, total: roll.total - roll.natural + op.value, natural: op.value };
          steps.push({ actorId: a.actorId, op: op.op, value: op.value, dice: [] });
          break;
        }
        case "ac_bonus": {
          const value = evaluate(op.value, a.numbers, rng, "roll").value;
          roll = { ...roll, acBonus: roll.acBonus + value };
          steps.push({ actorId: a.actorId, op: op.op, value, dice: [] });
          break;
        }
        case "damage_multiplier": {
          if (!roll.damage) break;
          roll = withDamageTotal({ ...roll, damage: { ...roll.damage, multiplier: roll.damage.multiplier * op.factor } });
          steps.push({ actorId: a.actorId, op: op.op, value: op.factor, dice: [] });
          break;
        }
        case "add_damage": {
          if (!roll.damage || (op.first_round && roll.firstRound !== true)) break;
          // V4-146 : au critique, les dés ajoutés sont doublés ; contre un type de créature visé, encore des dés (Châtiment divin).
          const auCritique = (f: FormulaNode) => (roll.critical ? doubleDiceCounts(f) : f);
          const vise = op.extra_vs && roll.targetCreatureType ? op.extra_vs.creature_types.includes(roll.targetCreatureType.toLowerCase()) : false;
          const valeur = evaluate(auCritique(op.formula), a.numbers, rng, "roll").value + (vise && op.extra_vs ? evaluate(auCritique(op.extra_vs.formula), a.numbers, rng, "roll").value : 0);
          // V4-146 : typés, ils restent à part (le radiant face aux défenses) ; sans type, ils sont du type du jet.
          // V4-197 : sans type après une conversion, ils sont du type choisi (`convert_damage`).
          const converti = op.damage_type ? undefined : roll.damage.converti;
          roll = withDamageTotal({
            ...roll,
            damage: op.damage_type
              ? { ...roll.damage, ajouts: [...(roll.damage.ajouts ?? []), { damageType: op.damage_type, amount: valeur }] }
              : converti
                ? { ...roll.damage, ajouts: ajouterAuType(roll.damage.ajouts ?? [], converti, valeur) }
                : { ...roll.damage, base: roll.damage.base + valeur },
          });
          steps.push({ actorId: a.actorId, op: op.op, value: valeur, dice: [] });
          break;
        }
        case "reroll_weapon_dice": {
          const armes = roll.damage?.weaponDice;
          if (!roll.damage || !armes) break;
          // Le plancher du premier jet vaut aussi pour la relance (Armes à deux mains : les 1 et 2 comptent 3).
          const dice = Array.from({ length: armes.count }, () => Math.max(rollDie(armes.faces, rng), armes.min ?? 1));
          const sum = dice.reduce((x, y) => x + y, 0);
          // « Utiliser l'un ou l'autre résultat » : le moteur garde le meilleur, il n'y a rien à préférer au moins bon.
          if (sum > armes.sum) roll = withDamageTotal({ ...roll, damage: { ...roll.damage, base: roll.damage.base + sum - armes.sum, weaponDice: { ...armes, sum } } });
          steps.push({ actorId: a.actorId, op: op.op, value: sum, dice });
          break;
        }
        case "redirect": {
          // V3.1-182 : celui qui réagit prend l'attaque pour lui (la CA reste celle que le service relira à la reprise).
          roll = { ...roll, target: a.actorId };
          steps.push({ actorId: a.actorId, op: op.op, value: 0, dice: [] });
          break;
        }
        case "replace_mastery": {
          // V4-70 : l'issue ne change pas ; le service applique la botte choisie après le verdict.
          if (roll.kind !== "attack") break;
          roll = { ...roll, masteryOverride: op.mastery };
          steps.push({ actorId: a.actorId, op: op.op, value: 0, dice: [] });
          break;
        }
        case "force_hit": {
          // V4-133 : la touche passe par le total (et un 1 naturel devient 2), que le solo comme la table relisent ;
          // le dé gardé n'atteint jamais la plage de critique : « vous touchez », pas « vous faites un critique ».
          if (roll.kind !== "attack") break;
          const ca = roll.ac === null ? null : roll.ac + roll.acBonus;
          const natural = roll.natural === 1 ? 2 : roll.natural;
          const hausse = (natural ?? 0) - (roll.natural ?? 0);
          roll = { ...roll, natural, total: ca === null ? roll.total + hausse : Math.max(roll.total + hausse, ca), forcedHit: true, forcedMiss: false };
          steps.push({ actorId: a.actorId, op: op.op, value: 0, dice: [] });
          break;
        }
        case "force_miss": {
          // V4-197 (Calque illusoire) : l'attaque rate d'office ; `outcomeOf` lit `forcedMiss` avant tout, critique compris.
          if (roll.kind !== "attack") break;
          roll = { ...roll, forcedMiss: true, forcedHit: false };
          steps.push({ actorId: a.actorId, op: op.op, value: 0, dice: [] });
          break;
        }
        // V4-197 : l'attaque en retour ne change pas le jet ; le service la joue après (`attaquesEnRetour`).
        case "weapon_attack":
          break;
        case "convert_damage": {
          // V4-197 (Frappes élémentaires) : la somme du coup part dans le type choisi, à part (les défenses lisent ce type).
          if (!roll.damage) break;
          const ajouts = ajouterAuType(roll.damage.ajouts ?? [], op.damage_type, roll.damage.base);
          roll = withDamageTotal({ ...roll, damageType: op.damage_type, damage: { ...roll.damage, base: 0, ajouts, converti: op.damage_type } });
          steps.push({ actorId: a.actorId, op: op.op, value: 0, dice: [] });
          break;
        }
        case "reservoir_takes": {
          // V4-197 (Égide projetée) : rien ne change au jet ; l'application des dégâts lit le réservoir, après les défenses.
          if (!roll.damage) break;
          roll = { ...roll, damage: { ...roll.damage, prisPar: { who: a.actorId, key: `reservoir:${op.key}` } } };
          steps.push({ actorId: a.actorId, op: op.op, value: 0, dice: [] });
          break;
        }
        case "reduce_damage": {
          // V4-172 : retirer d'abord de la somme du jet, puis des ajouts typés ; jamais sous 0.
          if (!roll.damage) break;
          const valeur = Math.max(0, evaluate(op.formula, a.numbers, rng, "roll").value);
          let reste = valeur;
          const base = Math.max(0, roll.damage.base - reste);
          reste -= roll.damage.base - base;
          const ajouts = (roll.damage.ajouts ?? []).map((x) => {
            const garde = Math.max(0, x.amount - reste);
            reste -= x.amount - garde;
            return { ...x, amount: garde };
          });
          roll = withDamageTotal({ ...roll, damage: { ...roll.damage, base, ...(roll.damage.ajouts ? { ajouts } : {}) } });
          steps.push({ actorId: a.actorId, op: op.op, value: valeur, dice: [] });
          break;
        }
        case "target_save": {
          // V4-197 (Coup meurtrier) : la cible sauvegarde ; ratée, les dégâts sont multipliés (le moteur lance son d20, règle 8).
          if (!roll.damage || (op.first_round && roll.firstRound !== true)) break;
          const d = rollDie(20, rng);
          const total = d + (roll.targetSaves?.[op.ability] ?? 0);
          const dc = evaluate(op.dc, a.numbers, rng, "roll").value;
          if (total < dc) roll = withDamageTotal({ ...roll, damage: { ...roll.damage, multiplier: roll.damage.multiplier * op.factor } });
          steps.push({ actorId: a.actorId, op: op.op, value: total, dice: [d] });
          break;
        }
        case "attacker_save": {
          if (roll.kind !== "attack") break;
          const d = rollDie(20, rng);
          const total = d + (roll.rollerSaves?.[op.ability] ?? 0);
          const dc = evaluate(op.dc, a.numbers, rng, "roll").value;
          if (total < dc) roll = { ...roll, forcedMiss: true };
          steps.push({ actorId: a.actorId, op: op.op, value: total, dice: [d] });
          break;
        }
      }
    }
  }
  return { roll, steps };
}

/**
 * Sens tactique — après les réactions, le jet rate-t-il encore ? Une attaque
 * ratée, un test ou une sauvegarde échoués ; une issue inconnue (pas de DD) :
 * non, rien n'est rendu.
 */
export function stillFailed(roll: PendingRoll): boolean {
  const outcome = outcomeOf(roll);
  return outcome === "miss" || outcome === "failure";
}

function attempt<T>(f: () => T): T | Error {
  try {
    return f();
  } catch (err) {
    return err instanceof Error ? err : new Error(String(err));
  }
}

const RANDOM_OPS: ReadonlySet<RollOperation["op"]> = new Set(["add_die", "reroll", "impose_disadvantage", "straight", "grant_advantage", "add_damage", "attacker_save", "target_save", "reroll_weapon_dice"]);

/**
 * La réaction changerait-elle l'issue ? Seulement quand rien n'est laissé au
 * dé (Bouclier, Coup de chance) ; sinon `null`, jamais une estimation.
 */
export function wouldChangeOutcome(roll: PendingRoll, operations: readonly RollOperation[], numbers: Readonly<Record<string, number>>): boolean | null {
  if (operations.length === 0 || operations.some((o) => RANDOM_OPS.has(o.op))) return null;
  const before = outcomeOf(roll);
  if (before === null) return null;
  const noDice: Rng = { nextInt: () => 0 };
  const after = attempt(() => outcomeOf(applyRollOperations(roll, [{ actorId: roll.roller, operations, numbers }], noDice).roll));
  // Une formule qui ne s'évalue pas : le moteur ne sait pas, il ne devine pas.
  if (after instanceof Error || after === null) return null;
  return after !== before;
}

/**
 * V4-173 — la variante d'une activation choisie d'office par le type des dégâts
 * (Défense du chasseur supérieure : la Résistance au type subi). `null` : aucune
 * variante pour ce type, ou une activation sans variante selon le type.
 */
export function varianteSelonLesDegats(activation: { variants?: readonly { id: string; damage_type?: string }[] | null }, type: string | null | undefined): string | null {
  if (!type) return null;
  const t = type.toLowerCase();
  return activation.variants?.find((v) => v.damage_type?.toLowerCase() === t)?.id ?? null;
}

/**
 * V4-197 — ce que le jet doit savoir pour les opérations du réservoir : le
 * premier round (Assassinat, Coup meurtrier) et les sauvegardes de la cible
 * qu'une opération lui impose. Lu seulement quand une réaction en dépend.
 */
export function exigencesDuJet(candidates: readonly { activation: { roll_operations?: readonly RollOperation[] } }[]): {
  premierRound: boolean;
  sauvegardesDeLaCible: ("str" | "dex" | "con" | "int" | "wis" | "cha")[];
  /** V4-197 (Fente) : l'élan minimal qu'une réaction exige ; `null` si aucune. */
  elanMin: number | null;
} {
  const ops = candidates.flatMap((c) => c.activation.roll_operations ?? []);
  const elans = candidates.flatMap((c) => {
    const t = (c.activation as { trigger?: { on: string; last_move_into_contact?: { min_m: number } } }).trigger;
    return t?.on === "roll" && t.last_move_into_contact ? [t.last_move_into_contact.min_m] : [];
  });
  return {
    elanMin: elans.length > 0 ? Math.min(...elans) : null,
    premierRound: ops.some((o) => (o.op === "add_damage" || o.op === "target_save") && o.first_round === true),
    sauvegardesDeLaCible: [...new Set(ops.flatMap((o) => (o.op === "target_save" ? [o.ability] : [])))],
  };
}

/**
 * V4-197 (Défense glorieuse, Esprit de la vengeance) — les attaques en retour que les réactions jouées doivent faire
 * après le jet : contre son auteur, seulement si l'attaque a raté quand l'opération le dit (`if_missed`).
 */
export function attaquesEnRetour(roll: PendingRoll, jouees: readonly { actorId: string; operations: readonly RollOperation[] }[]): { actorId: string; cible: string; melee: boolean }[] {
  const rate = roll.kind === "attack" && outcomeOf(roll) === "miss";
  return jouees.flatMap((c) =>
    c.operations.flatMap((o) => (o.op === "weapon_attack" && (!o.if_missed || rate) && c.actorId !== roll.roller ? [{ actorId: c.actorId, cible: roll.roller, melee: o.reach === "melee" }] : [])),
  );
}

/** V4-197 (Champ protecteur) : une fiche qui réagit aux dégâts d'un allié ; sans elle, le solo n'ouvre pas de fenêtre sur un compagnon touché. */
export function protegeSesAllies(features: readonly { activation?: { activations: readonly { trigger?: { on: string; subject?: string } }[] } }[]): boolean {
  return features.some((f) => (f.activation?.activations ?? []).some((a) => a.trigger?.on === "roll" && a.trigger.subject === "damage_against_ally"));
}
