import { maxDiceCounts } from "../formula/maxDice";
import type { Rng } from "../dice/rng";
import { evaluate } from "../formula/evaluate";
import type { FormulaNode } from "../formula/ast";
import type { Activation, ActivationBlockData } from "../schemas/rule-blocks/playable";
import { spendFromBudget, type ActionBudget, type BudgetKind } from "./actionBudget";
import type { ActiveDurableEffect } from "./durableEffects";
import { filtreDeCible, type TargetProfile } from "./targetRestriction";
import { runEffectList, type Repartition, type ReserveDeDegats } from "./effectList";
import { portEffet, tiragesDesTables, type ConditionNode, type EffectNode, type ResolvedEffect, type TriggerContext } from "./triggers";

/**
 * V3.1-129 (ADR 0060 §2 et §5) — jouer une règle, en fonction PURE.
 *
 * `planActivation` vérifie `requires`, le coût, les ressources et les cibles,
 * lance les dés par le `Rng` injecté (jamais un modèle : règle absolue 8),
 * résout les effets avec le vocabulaire des déclencheurs et rend un PLAN :
 * usages consommés, budget, effets résolus, effets qui durent à poser. Un
 * refus ne lance aucun dé et n'écrit rien. Le service applique le plan en
 * une seule écriture (V3.1-130).
 *
 * Dans les effets, `self` désigne celui qui active et `target` chaque cible :
 * la liste d'effets est résolue UNE fois par cible (une sauvegarde chacune).
 */

export type ActivationRefusal =
  | "unknown_activation"
  | "unknown_variant"
  | "requires_not_met"
  | "not_enough_resource"
  | "no_target"
  | "too_many_targets"
  | "unknown_target"
  | "unknown_effect"
  | "invalid_formula"
  /** V3.1-164 : un sort lancé sans emplacement, ou avec un emplacement plus bas que son niveau. */
  | "slot_too_low"
  /** V3.1-182 (ADR 0078) : une quantité choisie absente, nulle, ou au-delà de son maximum. */
  | "amount_out_of_range"
  /** V4-107 (B3) : une cible choisie que le filtre de l'activation refuse (type, taille, blessée…) ; `detail` : `<cible>:<raison>`. */
  | "target_filtered"
  /** V4-146 : un état à retirer que l'activation ne permet pas (ou demandé deux fois). */
  | "removal_not_allowed";

export interface ActivationPlan {
  activationId: string;
  variantId: string | null;
  /** Ce qui est dépensé, ressource par ressource. */
  spend: { key: string; amount: number }[];
  /** Usages consommés après l'activation (forme de `state.resources`). */
  used: Record<string, number>;
  /** Budget après paiement ; `null` hors combat (aucun budget tenu). */
  budget: ActionBudget | null;
  /** Le budget passe dans le rouge : le moteur l'affiche, il ne bloque pas (ADR 0029). */
  overBudget: boolean;
  effects: ResolvedEffect[];
  /** Les effets qui durent à poser, déjà ancrés (porteur, source, durée). */
  applied: ActiveDurableEffect[];
  /** V3.1-182 : l'objet de l'inventaire consommé (une fiole, une munition) ; le service le retire. */
  consume?: { key: string; count: number };
  /** V4-118 (H4) : la réserve de dégâts lancée (total, plafond, parts par défaut), pour la faire répartir à la table. */
  reserve?: ReserveDeDegats;
  /** V4-197 : le total d'un partage de PV (`split`), avant le plafond de chaque cible. */
  totalPartage?: number;
}

/** V4-118 (H13) : les tirages des tables sans remise, lus dans les usages (`table:<nom>` → un bit par entrée tirée). */
export function tablesDesUsages(used: Readonly<Record<string, number>>): Record<string, number> {
  return Object.fromEntries(Object.entries(used).filter(([k]) => k.startsWith("table:")));
}

export type ActivationResult = { ok: true; plan: ActivationPlan } | { ok: false; reason: ActivationRefusal; detail?: string };

/** `magic` se paie sur l'action ; `none`, sur rien. */
const BUDGET_DU_COUT: Record<Activation["cost"]["action"], BudgetKind | null> = {
  action: "action",
  magic: "action",
  bonus: "bonus",
  reaction: "reaction",
  free: "free",
  none: null,
  // V3.1-164 : hors combat compté (le solo), remplacer une attaque se paie sur l'action ; la table compte par `turnBudget.ts`.
  attack: "action",
};

class Refus extends Error {
  constructor(
    readonly reason: ActivationRefusal,
    readonly detail?: string,
  ) {
    super(reason);
  }
}

function nombre(node: FormulaNode, refs: Readonly<Record<string, number>>, rng: Rng): number {
  try {
    return evaluate(node, refs, rng, "roll").value;
  } catch (err) {
    throw new Refus("invalid_formula", err instanceof Error ? err.message : String(err));
  }
}

function conditionRemplie(node: ConditionNode, ctx: TriggerContext, actorId: string, rng: Rng, cibles: readonly string[] = []): boolean {
  // `requires` se lit avec les nombres de celui qui active (« niveau 3 ou plus »).
  const refs = ctx.actors[actorId]?.numbers ?? {};
  const n = (f: FormulaNode) => nombre(f, refs, rng);
  switch (node.op) {
    case "and":
      return node.args.every((a) => conditionRemplie(a, ctx, actorId, rng, cibles));
    case "or":
      return node.args.some((a) => conditionRemplie(a, ctx, actorId, rng, cibles));
    case "not":
      return !conditionRemplie(node.args[0], ctx, actorId, rng, cibles);
    case "eq":
      return n(node.args[0]) === n(node.args[1]);
    case "gte":
      return n(node.args[0]) >= n(node.args[1]);
    case "lte":
      return n(node.args[0]) <= n(node.args[1]);
    case "has_condition":
      return ctx.actors[node.who === "self" ? actorId : node.who]?.conditions.includes(node.key) ?? false;
    case "has_feature":
      return ctx.actors[node.who === "self" ? actorId : node.who]?.features.includes(node.key) ?? false;
    // V4-107 (B5) : une marque se lit sur l'acteur nommé (« self » : celui qui active).
    case "bears_effect": {
      // V4-247 (Trait ensorcelé) : `target`, chacune des cibles visées (au moins une) porte la marque.
      if (node.who === "target") {
        const from = node.from === "self" ? actorId : node.from;
        return cibles.length > 0 && cibles.every((c) => ctx.actors[c] !== undefined && portEffet(ctx.actors[c]!, node.key, from));
      }
      const porteur = ctx.actors[node.who === "self" ? actorId : node.who];
      return porteur !== undefined && portEffet(porteur, node.key, node.from === "self" ? actorId : node.from);
    }
    // Sans événement, ni position, ni jet en cours au clic : ces quatre-là ne peuvent pas être vrais ici.
    case "event_has":
    case "in_range":
    case "situation":
    case "save_vs_condition":
      return false;
  }
}

/**
 * V3.1-159 — `requires` d'une activation, lu avec les nombres de celui qui
 * active. Une formule invalide ne remplit pas la condition (le refus de
 * `planActivation` le dira au clic).
 */
export function requirementMet(activation: Pick<Activation, "requires">, ctx: TriggerContext, actorId: string, rng: Rng): boolean {
  if (!activation.requires) return true;
  try {
    return conditionRemplie(activation.requires, ctx, actorId, rng);
  } catch (err) {
    if (err instanceof Refus) return false;
    throw err;
  }
}

export function planActivation(p: {
  block: ActivationBlockData;
  activationId: string;
  variantId?: string | null;
  actorId: string;
  targetIds: readonly string[];
  /** Acteurs de la scène : celui qui active (ses nombres : `level`, `ability.*`, `spell_save_dc`…) et les cibles (`save.*`). */
  ctx: TriggerContext;
  /** Ressources calculées du personnage (`characterSheet().resources`) : clé et maximum. */
  resources: readonly { key: string; max: number }[];
  /** Usages déjà consommés (`state.resources`). */
  used: Readonly<Record<string, number>>;
  budget: ActionBudget | null;
  /** À qui est le tour : ancre « jusqu'à la fin de votre prochain tour ». */
  currentTurn: string | null;
  round: number | null;
  rng: Rng;
  locale?: string;
  /** V3.1-164 (ADR 0076) : le niveau de l'emplacement dépensé pour un sort (`slot.level` dans les formules). */
  slotLevel?: number;
  /** V3.1-182 (ADR 0078) : la quantité choisie par la joueuse (`amount` dans les formules), bornée par `activation.amount.max`. */
  amount?: number;
  /**
   * V4-107 (B3) : le profil des cibles (type, taille, PV, états…), lu par
   * l'appelant, pour le filtre de l'activation. Une cible sans profil passe :
   * on ne refuse pas sans savoir.
   */
  profiles?: Readonly<Record<string, TargetProfile>>;
  /** V4-146 : les états que le geste retire aussi à la cible (`activation.removable_conditions`, Toucher réparateur). */
  retraits?: readonly string[];
  /** V4-108 : les créatures que la zone posée épargne (Esprits gardiens), désignées au lancement. */
  spared?: readonly string[];
  /** V4-197 (Châtiment d'exaltation) : le total déjà tiré et les parts choisies d'un partage de PV temporaires. */
  partage?: { total?: number; parts?: Readonly<Record<string, number>> };
  /** V4-171 (Guérison suprême) : les dés des soins de l'activation valent leur maximum. */
  maxHealDice?: boolean;
  /** V4-167 : la cible `{choice:…}` d'un modificateur de zone, selon les choix du lanceur. */
  resoudreCible?: (target: string) => string | null;
  /** V4-118 (H4) : comment répartir une réserve de dégâts (la phrase du solo). */
  repartition?: Repartition;
}): ActivationResult {
  try {
    const activation = p.block.activations.find((a) => a.id === p.activationId);
    if (!activation) throw new Refus("unknown_activation");
    const variant = p.variantId ? activation.variants?.find((v) => v.id === p.variantId) : undefined;
    if (p.variantId && !variant) throw new Refus("unknown_variant");
    let cost = variant?.cost ?? activation.cost;
    let effects: EffectNode[] = variant ? variant.effects : activation.effects;
    // V4-146 : les états retirés du même geste, chacun à son prix, ajouté au coût de la même ressource. Un état que la
    // cible ne porte pas (ses états connus) n'est ni retiré ni payé (esquisse A).
    const demandes = p.retraits ?? [];
    const permis = activation.removable_conditions;
    if (demandes.length > 0) {
      if (!permis || variant || new Set(demandes).size !== demandes.length) throw new Refus("removal_not_allowed");
      const hors = demandes.find((k) => !permis.keys.includes(k));
      if (hors) throw new Refus("removal_not_allowed", hors);
    }
    const portes = p.targetIds.length === 1 ? p.ctx.actors[p.targetIds[0]!]?.conditions.map((c) => c.toLowerCase()) : undefined;
    const retraits = portes ? demandes.filter((k) => portes.includes(k)) : [...demandes];
    if (permis && retraits.length > 0) {
      const prix: FormulaNode = { op: "num", value: permis.cost_each * retraits.length };
      const deja = cost.resources.find((r) => r.key === permis.resource);
      cost = {
        ...cost,
        resources: deja
          ? cost.resources.map((r) => (r === deja ? { ...r, amount: { op: "add", args: [r.amount, prix] } } : r))
          : [...cost.resources, { key: permis.resource, amount: prix }],
      };
    }

    const actor = p.ctx.actors[p.actorId];
    if (!actor) throw new Refus("unknown_target", p.actorId);
    // V3.1-164 : un sort demande un emplacement d'au moins son niveau, AVANT le moindre dé.
    if (cost.slot && (p.slotLevel === undefined || p.slotLevel < cost.slot.level)) throw new Refus("slot_too_low");
    let refs: Readonly<Record<string, number>> = p.slotLevel === undefined ? actor.numbers : { ...actor.numbers, "slot.level": p.slotLevel };
    // V3.1-182 : une quantité choisie (Imposition des mains) : entière, d'au moins 1, au plus son maximum ; AVANT le moindre dé.
    if (activation.amount) {
      const max = nombre(activation.amount.max, refs, p.rng);
      // V4-146 : avec des états retirés, la quantité peut être nulle (retirer sans soigner) ; les effets de soin tombent alors.
      const plancher = demandes.length > 0 ? 0 : 1;
      if (p.amount === undefined || !Number.isInteger(p.amount) || p.amount < plancher || p.amount > max) throw new Refus("amount_out_of_range");
      refs = { ...refs, amount: p.amount };
      if (p.amount === 0) effects = [];
    }
    if (retraits.length > 0) effects = [...effects, ...retraits.map((key): EffectNode => ({ action: "remove_condition", who: "target", key }))];
    if (p.maxHealDice) effects = soinsAuMaximum(effects);
    // Les effets lisent les mêmes nombres que le coût (`slot.level`, `amount`).
    const ctxEffets: TriggerContext = refs === actor.numbers ? p.ctx : { ...p.ctx, actors: { ...p.ctx.actors, [p.actorId]: { ...actor, numbers: refs } } };

    // V4-111 (brique A5) : la condition lit les mêmes nombres que le coût (« jusqu'à 3 charges » : `slot.level` au plus 3).
    if (activation.requires && !conditionRemplie(activation.requires, ctxEffets, p.actorId, p.rng, p.targetIds)) throw new Refus("requires_not_met");

    // Ressources : tout ou rien, AVANT le moindre dé.
    const spend = cost.resources.map((r) => ({ key: r.key, amount: nombre(r.amount, refs, p.rng) }));
    const used: Record<string, number> = { ...p.used };
    for (const s of spend) {
      const max = p.resources.find((r) => r.key === s.key)?.max ?? 0;
      const deja = used[s.key] ?? 0;
      if (deja + s.amount > max) throw new Refus("not_enough_resource", s.key);
      used[s.key] = deja + s.amount;
    }

    // Cibles.
    let cibles: string[];
    if (activation.targets.kind === "self") {
      cibles = [p.actorId];
    } else if (activation.targets.kind === "area") {
      // V3.1-169 (ADR 0077) : les cibles d'une zone sont calculées par le serveur sur le plan (`areaTargets`) : ni plafond, ni minimum.
      const absente = p.targetIds.find((t) => !p.ctx.actors[t]);
      if (absente) throw new Refus("unknown_target", absente);
      cibles = [...p.targetIds];
    } else {
      if (p.targetIds.length === 0) throw new Refus("no_target");
      const max = activation.targets.count ? nombre(activation.targets.count, refs, p.rng) : 1;
      if (p.targetIds.length > max) throw new Refus("too_many_targets");
      const absente = p.targetIds.find((t) => !p.ctx.actors[t]);
      if (absente) throw new Refus("unknown_target", absente);
      cibles = [...p.targetIds];
    }

    // V4-107 (B3) : le filtre de cible, le même que celui des sorts. Une cible choisie refusée arrête tout, avant le moindre dé ;
    // dans une zone, le filtre trie seulement qui est touché (Esprits gardiens n'atteint pas qui il ne vise pas).
    const filtre = activation.targets.filter;
    if (filtre && p.profiles && activation.targets.kind !== "self") {
      const tries: string[] = [];
      for (const id of cibles) {
        const profil = p.profiles[id];
        const verdict = profil ? filtreDeCible(filtre, profil) : ({ ok: true } as const);
        if (verdict.ok) tries.push(id);
        else if (activation.targets.kind !== "area") throw new Refus("target_filtered", `${id}:${verdict.reason}`);
      }
      cibles = tries;
    }

    // Budget : payé, jamais bloquant (ADR 0029).
    const kind = BUDGET_DU_COUT[cost.action];
    let budget = p.budget;
    let overBudget = false;
    if (budget && kind) {
      const r = spendFromBudget(budget, kind);
      budget = r.budget;
      overBudget = r.overBudget;
    }

    // Effets : V4-61 (ADR 0152), la seule exécution d'une liste d'effets — une résolution par cible, les effets qui durent ancrés.
    const run = runEffectList({
      parUnSort: cost.slot !== undefined && !cost.slot.pact,
      effects,
      durableEffects: p.block.durable_effects,
      actorId: p.actorId,
      targetIds: cibles,
      // V4-118 (H13) : les tables sans remise lisent ce qui en est déjà tiré, gardé dans les usages (`table:<nom>`).
      ctx: { ...ctxEffets, tablesDrawn: tablesDesUsages(p.used) },
      originId: activation.id,
      currentTurn: p.currentTurn,
      round: p.round,
      rng: p.rng,
      ...(p.locale !== undefined ? { locale: p.locale } : {}),
      ...(p.spared ? { spared: p.spared } : {}),
      ...(p.resoudreCible ? { resoudreCible: p.resoudreCible } : {}),
      ...(p.profiles ? { profiles: p.profiles } : {}),
      ...(p.partage ? { partage: p.partage } : {}),
      ...(p.repartition ? { repartition: p.repartition } : {}),
    });
    if (!run.ok) throw new Refus(run.reason, run.detail);
    const resolved = run.effects;
    const applied = run.applied;
    Object.assign(used, tiragesDesTables(resolved));

    return {
      ok: true,
      plan: {
        activationId: activation.id, variantId: variant?.id ?? null, spend, used, budget, overBudget, effects: resolved, applied,
        ...(cost.consume_item ? { consume: { key: cost.consume_item.key, count: cost.consume_item.count } } : {}),
        ...(run.reserve ? { reserve: run.reserve } : {}),
        ...(run.totalPartage !== undefined ? { totalPartage: run.totalPartage } : {}),
      },
    };
  } catch (err) {
    if (err instanceof Refus) return err.detail === undefined ? { ok: false, reason: err.reason } : { ok: false, reason: err.reason, detail: err.detail };
    throw err;
  }
}

/** V4-171 (Guérison suprême) : chaque soin de la liste, branches de sauvegarde comprises, avec ses dés au maximum. */
export function soinsAuMaximum(effects: readonly EffectNode[]): EffectNode[] {
  return effects.map((e): EffectNode => {
    if (e.action === "heal") return { ...e, amount: maxDiceCounts(e.amount) };
    if (e.action === "saving_throw") return { ...e, ...(e.on_fail ? { on_fail: soinsAuMaximum(e.on_fail) } : {}), ...(e.on_pass ? { on_pass: soinsAuMaximum(e.on_pass) } : {}) };
    return e;
  });
}

/**
 * ADR 0060 §4 — les blocs qui portent de la mécanique jouée par le moteur.
 * Une fiche qui n'a que de la prose (`description`, `traits`…) n'est pas
 * évaluée ; elle le devient en recevant l'un de ceux-ci, ou des lacunes.
 */
export const MECHANICAL_BLOCK_TYPES = [
  "modifiers",
  "triggers",
  "resources",
  "activation",
  // V4-211 : ce qu'elle propose de cocher à un jet.
  "roll_options",
  "effects",
  "weapon",
  "armor",
  "choices",
  // V4-57 (ADR 0155) : sorts accordés d'office, lus par la fiche calculée.
  "granted_spells",
  "character_rules",
  "class_progression",
] as const;

export type CoverageState = "playable" | "partial" | "unevaluated";

/** Calculé, jamais stocké : jouable (un bloc mécanique, aucune lacune), partielle (des lacunes), non évaluée. */
export function coverageState(p: { blockTypes: readonly string[]; gaps: readonly unknown[] }): CoverageState {
  if (p.gaps.length > 0) return "partial";
  return p.blockTypes.some((t) => (MECHANICAL_BLOCK_TYPES as readonly string[]).includes(t)) ? "playable" : "unevaluated";
}

/** V4-197 — la clé d'usage du tour qui date une règle jouée, pour une activation qui la suit (`after_rule`). */
export const onceApresLaRegle = (ruleKey: string): string => `apres:${ruleKey}`;

/**
 * V4-197 — les clés à dater quand on joue `ruleKey` : seulement si l'une des règles du personnage dit la suivre.
 * Foulée destructrice (« lorsque vous recourez à Porté par le vent ») : `<règle>#<activation>` ne suit que cette
 * activation de la règle, datée quand `activationId` est celle-là.
 */
export function onceAJouer(ruleKey: string, features: readonly { activation?: { activations: readonly { after_rule?: readonly string[] }[] } }[], activationId?: string): string[] {
  const suivies = new Set(features.flatMap((f) => (f.activation?.activations ?? []).flatMap((a) => a.after_rule ?? [])));
  const precise = activationId === undefined ? null : `${ruleKey}#${activationId}`;
  return [...(suivies.has(ruleKey) ? [onceApresLaRegle(ruleKey)] : []), ...(precise !== null && suivies.has(precise) ? [onceApresLaRegle(precise)] : [])];
}

/**
 * V3.1-185, V4-195 — personne n'est visé : l'activation se donne-t-elle à qui agit ? Hors combat, une aptitude qui
 * vise une créature ou un allié s'applique à soi (Imposition des mains) ; avec `self_if_none` (Souffle du dragon),
 * en combat aussi. Viser un adversaire n'y tombe jamais.
 */
/**
 * V4-197 (Bouffée de Sorcellerie sauvage) : la cible « au hasard », un tirage du serveur parmi les candidates
 * (déjà filtrées : à portée, debout) ; `null` quand il n'y en a aucune.
 */
export function cibleAuHasard<T>(candidates: readonly T[], rng: Rng): T | null {
  if (candidates.length === 0) return null;
  return candidates[rng.nextInt(candidates.length)] ?? null;
}

export function viseSoiFauteDeCible(targets: { kind: string; self_if_none?: true }, nombreDeCibles: number, enCombat: boolean): boolean {
  if (nombreDeCibles > 0 || (targets.kind !== "creature" && targets.kind !== "ally")) return false;
  return !enCombat || targets.self_if_none === true;
}

/**
 * V4-197 (Linceul d'ombre : Déluge ombreux) — un effet qui dure sur le personnage rend une activation gratuite :
 * le modificateur `free_activation.<règle>#<activation>` (op `set`) ; elle garde son coût d'action, sans ressource.
 */
export const PREFIXE_ACTIVATION_GRATUITE = "free_activation.";
export function activationSansRessource(effets: readonly { modifiers: readonly { target: string }[] }[], ruleKey: string, activationId: string): boolean {
  const cible = `${PREFIXE_ACTIVATION_GRATUITE}${ruleKey}#${activationId}`;
  return effets.some((e) => e.modifiers.some((m) => m.target === cible));
}
