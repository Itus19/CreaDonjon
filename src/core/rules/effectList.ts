import type { Rng } from "../dice/rng";
import { evaluate } from "../formula/evaluate";
import type { FormulaNode } from "../formula/ast";
import { doubleDiceCounts } from "../formula/doubleDice";
import type { DurableEffect } from "../schemas/rule-blocks/effectVocabulary";
import { instantiateDurableEffect, type ActiveDurableEffect } from "./durableEffects";
import { figerPeriodiques, figerZone } from "./zones";
import { effectBranches, resolveEffectList, type EffectNode, type ResolvedEffect, type TriggerContext } from "./triggers";
import { filtreDeCible, type TargetProfile } from "./targetRestriction";

/**
 * V4-61 (ADR 0152 §2) — LA fonction qui exécute une liste d'effets du
 * vocabulaire commun, quelle que soit la fiche qui la porte : l'activation
 * d'une aptitude (`planActivation`), puis le sort (V4-55), l'action d'une
 * créature (V4-104), l'objet (V4-59).
 *
 * Elle résout la liste UNE fois par cible (une sauvegarde chacune), avec les
 * dés du `Rng` injecté (jamais un modèle : règle absolue 8), et ancre les
 * effets qui durent sur leur porteur. Elle ne paie rien et n'écrit rien :
 * le coût est l'affaire de l'appelant, et `applyEffects` (`turn.ts`)
 * applique ensuite les effets résolus à l'état du tour.
 *
 * Dans les effets, `self` désigne celui qui agit et `target` chaque cible.
 * Les formules lisent les nombres de celui qui agit dans `ctx` (l'appelant y
 * ajoute `slot.level` ou `amount` s'il le faut) ; le DD d'une sauvegarde
 * répétée et les valeurs d'un jeton se calculent ici, à la pose, et se figent.
 */

/**
 * V4-120 — ce que le lanceur de dés partagés sait du montant qu'il lance :
 * l'effet (dégâts, soins, PV temporaires), le type de dégâts, si la branche
 * vient d'une attaque critique (les dés se doublent), et son rang (0 : le
 * premier montant lancé, la formule principale du sort).
 */
export interface SharedDiceInfo {
  action: "deal_damage" | "heal" | "temp_hp";
  damageType: string | undefined;
  critical: boolean;
  index: number;
}

/** Lance une formule pour tout le lancer et rend son total. L'appelant y joint ses bonus et son journal. */
export type SharedDiceRoller = (formula: FormulaNode, info: SharedDiceInfo) => number;

/** Le jet d'attaque déjà tranché par l'appelant (le jet du personnage, avec ses bonus) : on suit sa branche. `hit: null`, aucune branche. */
export interface AttackVerdict {
  hit: boolean | null;
  critical: boolean;
}

export type EffectListRefusal = "unknown_effect" | "invalid_formula";

export type EffectListResult =
  | {
      ok: true;
      effects: ResolvedEffect[];
      applied: ActiveDurableEffect[];
      /** V4-118 (H4) : la première réserve de dégâts de la liste — lancée, son plafond, ses parts par cible. */
      reserve?: ReserveDeDegats;
      /** V4-197 : le total d'un partage de PV (`split`), tiré avant le plafond de chaque cible. */
      totalPartage?: number;
    }
  | { ok: false; reason: EffectListRefusal; detail: string };

/** Remplace `self` et `target` par des identifiants d'acteurs, partout où un acteur est nommé. */
export function bindActors<T>(value: T, roles: Readonly<Record<string, string>>): T {
  const swap = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(swap);
    if (v === null || typeof v !== "object") return v;
    const out: Record<string, unknown> = {};
    for (const [key, x] of Object.entries(v)) {
      out[key] = (key === "who" || key === "of" || key === "from" || key === "swap_with") && typeof x === "string" && x in roles ? roles[x] : swap(x);
    }
    return out;
  };
  return swap(value) as T;
}

/**
 * V4-191 — les dégâts qui épargnent un type de créature (`except_creature_types`, Traversée
 * des enfers : « 8d10 dégâts psychiques si elle n'est pas un Fiélon ») sont retirés pour une
 * cible dont le type est connu et exclu, branches comprises ; le reste de la liste joue.
 * Un type inconnu ne retire rien : la table tranche (V4-107).
 */
export function sansDegatsEpargnes(effects: readonly EffectNode[], profil: TargetProfile | undefined): EffectNode[] {
  const garde = (liste: readonly EffectNode[]): EffectNode[] =>
    liste.flatMap((e): EffectNode[] => {
      if (e.action === "deal_damage") {
        if (e.except_creature_types && profil && !filtreDeCible({ exclude_creature_types: e.except_creature_types }, profil).ok) return [];
        if (e.amount_if_wounded === undefined) return [e];
        // V4-247 (Glas) : le second montant sur une cible blessée ; PV inconnus, le premier.
        const { amount_if_wounded: siBlessee, ...reste } = e;
        return [profil?.hp && profil.hp.current < profil.hp.max ? { ...reste, amount: siBlessee } : reste];
      }
      if (e.action === "saving_throw") return [{ ...e, ...(e.on_fail ? { on_fail: garde(e.on_fail) } : {}), ...(e.on_pass ? { on_pass: garde(e.on_pass) } : {}) }];
      if (e.action === "attack") return [{ ...e, ...(e.on_hit ? { on_hit: garde(e.on_hit) } : {}), ...(e.on_miss ? { on_miss: garde(e.on_miss) } : {}) }];
      if (e.action === "hp_threshold") return [{ ...e, ...(e.on_under ? { on_under: garde(e.on_under) } : {}), ...(e.on_over ? { on_over: garde(e.on_over) } : {}) }];
      return [e];
    });
  return garde(effects);
}

/** V4-191 — la liste porte-t-elle des dégâts qui épargnent un type ? L'appelant lit alors le profil des cibles. */
export function aDesDegatsEpargnes(effects: readonly EffectNode[]): boolean {
  return effects.some((e) => (e.action === "deal_damage" && (e.except_creature_types !== undefined || e.amount_if_wounded !== undefined)) || effectBranches(e).some(aDesDegatsEpargnes));
}

class Refus extends Error {
  constructor(
    readonly reason: EffectListRefusal,
    readonly detail: string,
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

/** V4-195 : la sauvegarde d'une explosion autour de la cible (`splash_m`, Couteau de glace). */
function estUnEclat(e: EffectNode): boolean {
  return e.action === "saving_throw" && e.splash_m !== undefined;
}

export function runEffectList(p: {
  effects: readonly EffectNode[];
  /** Les effets qui durent que la fiche décrit (`durable_effects`) : `apply_effect` les cite par leur `id`. */
  durableEffects: readonly DurableEffect[];
  /** Celui qui agit : `self` dans les effets, source des effets qui durent. */
  actorId: string;
  /** Les cibles déjà choisies et vérifiées par l'appelant, dans l'ordre. */
  targetIds: readonly string[];
  ctx: TriggerContext;
  /** Ce qui ancre l'instance d'un effet qui dure (`<originId>:<effet>:<porteur>`) : l'id de l'activation, la clé du sort. */
  originId: string;
  /** À qui est le tour : ancre « jusqu'à la fin de votre prochain tour ». */
  currentTurn: string | null;
  round: number | null;
  rng: Rng;
  locale?: string;
  /**
   * V4-120 — les dés d'un sort se lancent une fois pour tout le lancer (règle 2024 :
   * « un effet qui inflige des dégâts à plusieurs cibles en même temps les lance une
   * fois pour toutes ») : chaque montant est lancé avant la première cible, et les
   * sous-arbres identiques du même effet et du même type (les 8d6 de l'échec et de la
   * moitié) reçoivent le même total. `true` : avec le `Rng` ; une fonction : l'appelant
   * lance (bonus de la fiche, Surcharge, journal des jets). Les branches d'une attaque
   * que l'exécuteur lance lui-même restent par cible.
   */
  sharedDice?: boolean | SharedDiceRoller;
  /** V4-120 — l'attaque déjà lancée par l'appelant : chaque `attack` de premier rang cède la place à la branche du verdict. */
  attackVerdict?: AttackVerdict;
  /** V4-108 : les créatures que le lanceur désigne pour qu'une zone les épargne (Esprits gardiens), en clés de porteur. */
  spared?: readonly string[];
  /** V4-167 : la cible `{choice:…}` d'un modificateur de zone, selon les choix du lanceur (Sanctuaire de dame Nature). */
  resoudreCible?: (target: string) => string | null;
  /** V4-191 : ce que l'appelant sait de chaque cible (son type), pour les dégâts qui épargnent un type. Absent : rien n'est retiré. */
  profiles?: Readonly<Record<string, TargetProfile>>;
  /**
   * V4-197 (Châtiment d'exaltation, esquisse A) : des PV temporaires partagés (`temp_hp.split`) dont le total est déjà
   * tiré (`total`, le jet d'abord) et les parts choisies par cible (`parts`, en clés de porteur). Sans parts : parts égales.
   */
  partage?: { total?: number; parts?: Readonly<Record<string, number>> };
  /** V4-118 (H4) : comment répartir une réserve de dégâts (parts choisies, une cible d'abord, à parts égales). Absente : la répartition par défaut. */
  repartition?: Repartition;
  /** V4-197 (Résistance aux sorts) : la liste est celle d'un sort ; ses dégâts le disent (`from_spell`). */
  parUnSort?: boolean;
}): EffectListResult {
  try {
    const refs = p.ctx.actors[p.actorId]?.numbers ?? {};
    const fired = { event: "spell_cast" as const, subject: p.actorId };
    const effects: ResolvedEffect[] = [];
    const tranche = p.attackVerdict ? suivreLeVerdict(p.effects, p.attackVerdict) : p.effects.map((e) => ({ effect: e, critical: false }));
    const liste = p.sharedDice
      ? figerLesDes(tranche, typeof p.sharedDice === "function" ? p.sharedDice : (f, info) => nombre(info.critical ? doubleDiceCounts(f) : f, refs, p.rng))
      : tranche.map((t) => (t.critical ? critEffects([t.effect])[0]! : t.effect));
    // V4-171 (Survivance) : un soin à réserve se lance UNE fois ; chaque cible puise dans ce qui reste, dans l'ordre.
    const reserves = new Map<number, number>();
    // V4-118 (H4) : des dégâts à réserve aussi, mais leur part se décide ici, avant la cible (la Résistance joue ensuite).
    const parts = new Map<number, { parts: Map<string, number>; ratios: { on_fail: number[]; on_pass: number[] } }>();
    let reserve: ReserveDeDegats | undefined;
    liste.forEach((e, i) => {
      if (e.action === "heal" && e.pool) reserves.set(i, Math.max(0, Math.floor(nombre(e.amount, refs, p.rng))));
      // La réserve : des dégâts de premier rang, ou ceux des branches d'une sauvegarde (la part d'une réussite suit
      // le rapport des deux branches : la moitié d'un sort « pour moitié », lu sur les dés figés une fois).
      const enBranches = e.action === "saving_throw" ? [...(e.on_fail ?? []), ...(e.on_pass ?? [])].filter(estUneReserve) : [];
      const tete = e.action === "deal_damage" && e.pool ? e : e.action === "saving_throw" ? ((e.on_fail ?? []).find(estUneReserve) ?? enBranches[0]) : undefined;
      if (!tete) return;
      const plafond = tete.max_per_target ? Math.max(0, Math.floor(nombre(tete.max_per_target, refs, p.rng))) : null;
      const total = Math.max(0, Math.floor(nombre(tete.amount, refs, p.rng)));
      const rapport = (n: EffectNode) => (estUneReserve(n) ? (total > 0 ? Math.max(0, nombre(n.amount, refs, p.rng)) / total : 1) : 1);
      const ratios = e.action === "saving_throw" ? { on_fail: (e.on_fail ?? []).map(rapport), on_pass: (e.on_pass ?? []).map(rapport) } : { on_fail: [], on_pass: [] };
      const repartie = repartirDesDegats(total, p.targetIds, plafond, p.repartition);
      parts.set(i, { parts: repartie, ratios });
      reserve ??= { total, plafond, parts: Object.fromEntries(repartie), ...(tete.damage_type ? { damage_type: tete.damage_type } : {}) };
    });
    // V4-197 (Châtiment d'exaltation) : des PV temporaires lancés une fois, partagés (parts choisies, sinon égales).
    const partages = new Map<number, number[]>();
    const partagesTotaux = new Map<number, number>();
    liste.forEach((e, i) => {
      // V4-197 (Chevauchée mécanique) : un soin partagé aussi.
      if ((e.action !== "temp_hp" && e.action !== "heal") || !e.split || p.targetIds.length === 0) return;
      const total = Math.max(0, Math.floor(p.partage?.total ?? nombre(e.amount, refs, p.rng)));
      partagesTotaux.set(i, total);
      // V4-197 (Chevauchée mécanique) : un soin à réserve sans parts choisies se donne dans l'ordre (`pool`), pas à parts égales.
      if (e.action === "heal" && e.pool && !p.partage?.parts) return;
      partages.set(i, partagerLesPv(total, p.targetIds, p.partage?.parts));
    });
    const aDesEclats = liste.some(estUnEclat);
    for (const [k, cible] of p.targetIds.entries()) {
      const puisee =
        reserves.size === 0 && parts.size === 0 && partages.size === 0
          ? liste
          : liste.map((e, i): EffectNode => {
              if (partages.has(i) && (e.action === "temp_hp" || e.action === "heal")) return { ...e, amount: { op: "num", value: partages.get(i)![k]! } };
              if (reserves.has(i) && e.action === "heal") return { ...e, amount: { op: "num", value: reserves.get(i)! } };
              const info = parts.get(i);
              if (!info) return e;
              const part = info.parts.get(cible) ?? 0;
              if (e.action === "deal_damage") return { ...e, amount: { op: "num", value: part } };
              if (e.action === "saving_throw") {
                const plier = (branche: readonly EffectNode[] | undefined, r: number[]) =>
                  branche?.map((n, k): EffectNode => (estUneReserve(n) ? { ...n, amount: { op: "num", value: Math.floor(part * (r[k] ?? 1)) } } : n));
                return { ...e, ...(e.on_fail ? { on_fail: plier(e.on_fail, info.ratios.on_fail)! } : {}), ...(e.on_pass ? { on_pass: plier(e.on_pass, info.ratios.on_pass)! } : {}) };
              }
              return e;
            });
      // V4-195 (Couteau de glace) : une liste qui explose (`splash_m`) vise d'abord sa cible ; les cibles suivantes sont ses
      // voisines, qui ne font que la sauvegarde de l'explosion (ni l'attaque ni ce qu'elle impose).
      // V4-247 (Flèche de foudre) : une explosion `splash_skips_target` épargne la cible elle-même.
      const pourCible = k > 0 && aDesEclats ? puisee.filter(estUnEclat) : puisee.filter((e) => !(estUnEclat(e) && e.action === "saving_throw" && e.splash_skips_target));
      const lies = bindActors(sansDegatsEpargnes(pourCible, p.profiles?.[cible]), { self: p.actorId, target: cible });
      const avant = effects.length;
      try {
        effects.push(...resolveEffectList(lies, p.ctx, fired, p.rng));
      } catch (err) {
        throw new Refus("invalid_formula", err instanceof Error ? err.message : String(err));
      }
      // V4-197 (Bouffée : drain nécrotique) : qui agit regagne autant de PV que les dégâts d'un drain.
      const draine = effects.slice(avant).reduce((s, e) => s + (e.action === "deal_damage" && e.drain ? Math.max(0, e.amount) : 0), 0);
      if (draine > 0) effects.push({ action: "heal", who: p.actorId, amount: draine });
      if (reserves.size > 0) {
        const recu = effects.slice(avant).reduce((s, e) => s + (e.action === "heal" && e.who === cible ? e.amount : 0), 0);
        // Une seule réserve par liste en pratique (Survivance) ; s'il y en a plusieurs, chacune perd ce que la cible a reçu.
        for (const [i, reste] of reserves) reserves.set(i, Math.max(0, reste - recu));
      }
    }

    const applied: ActiveDurableEffect[] = [];
    for (const e of effects) {
      if (e.action !== "apply_effect") continue;
      const def = p.durableEffects.find((d) => d.id === e.effect);
      if (!def) throw new Refus("unknown_effect", e.effect);
      // V4-197 (Chevauchée mécanique) : un effet sur soi, dans une liste jouée pour chaque cible, ne se pose qu'une fois.
      if (applied.some((a) => a.effectId === def.id && a.bearer === e.who && a.activationId === p.originId)) continue;
      // V3.1-195 : le DD du JS répété se calcule ICI, avec les nombres de la source, et se fige.
      const repeatSaveDc = def.repeat_save ? nombre(def.repeat_save.dc, refs, p.rng) : undefined;
      // V4-193 : et celui de la libération (Frappe piégeuse : le DD du sort).
      const escapeDc = def.escape ? nombre(def.escape.dc, refs, p.rng) : undefined;
      // V4-195 : et celui de la garde (Sanctuaire : le DD du sort).
      const wardDc = def.ward ? nombre(def.ward.dc, refs, p.rng) : undefined;
      // V3.1-163 (ADR 0101) : les valeurs du jeton aussi (le dé du barde, selon le niveau du barde).
      // V4-197 (Jeu de jambes défensif) : les ajouts lancés une fois à la pose.
      const frozen = def.frozen_modifiers?.map((m) => nombre(m.value, refs, p.rng));
      const tokenUses = def.token?.uses_formula ? Math.max(1, Math.trunc(nombre(def.token.uses_formula, refs, p.rng))) : undefined;
      const tokenValues = def.token?.values ? Object.fromEntries(Object.entries(def.token.values).map(([k, f]) => [k, nombre(f, refs, p.rng)])) : undefined;
      // V4-108 : la zone et l'effet de chaque tour se figent aussi (DD du lanceur, niveau d'emplacement) ; les dés restent des dés.
      let zone: ReturnType<typeof figerZone> | undefined;
      let periodic: ReturnType<typeof figerPeriodiques> | undefined;
      try {
        zone = def.zone ? figerZone(def.zone, refs, p.spared, p.resoudreCible) : undefined;
        periodic = def.periodic ? figerPeriodiques(def.periodic, refs) : undefined;
      } catch (err) {
        throw new Refus("invalid_formula", err instanceof Error ? err.message : String(err));
      }
      // V4-167 : la durée en formule (Forme sauvage : niveau de Druide / 2 heures), et la forme que la même
      // activation donne à ce porteur (l'effet la garde : la fiche en lit le profil tant qu'il dure).
      const d = def.duration;
      const durationAmount = "amount_formula" in d && d.amount_formula ? nombre(d.amount_formula, refs, p.rng) : undefined;
      const forme = effects.find((x): x is Extract<ResolvedEffect, { action: "transform" }> => x.action === "transform" && x.who === e.who)?.form;
      applied.push(
        instantiateDurableEffect(def, {
          ...(durationAmount !== undefined ? { durationAmount } : {}),
          ...(forme ? { form: forme } : {}),
          bearer: e.who,
          source: p.actorId,
          activationId: p.originId,
          round: p.round,
          currentTurn: p.currentTurn,
          locale: p.locale,
          ...(repeatSaveDc !== undefined ? { repeatSaveDc } : {}),
          ...(escapeDc !== undefined ? { escapeDc } : {}),
          ...(wardDc !== undefined ? { wardDc } : {}),
          ...(tokenValues ? { tokenValues } : {}),
          ...(tokenUses !== undefined ? { tokenUses } : {}),
          ...(frozen ? { frozen } : {}),
          ...(refs["slot.level"] !== undefined ? { slotLevel: refs["slot.level"] } : {}),
          // V4-112 (C20) : un effet posé avec un emplacement est un sort de ce niveau (Dissipation de la magie).
          ...(refs["slot.level"] !== undefined && refs["slot.level"] > 0 ? { spellLevel: refs["slot.level"] } : {}),
          ...(zone ? { zone } : {}),
          ...(periodic ? { periodic } : {}),
        }),
      );
    }
    const totalPartage = [...partagesTotaux.values()][0];
    if (p.parUnSort) for (let i = 0; i < effects.length; i++) {
      const e = effects[i]!;
      if (e.action === "deal_damage") effects[i] = { ...e, from_spell: true };
    }
    return { ok: true, effects, applied, ...(reserve ? { reserve } : {}), ...(totalPartage !== undefined ? { totalPartage } : {}) };
  } catch (err) {
    if (err instanceof Refus) return { ok: false, reason: err.reason, detail: err.detail };
    throw err;
  }
}

/** Un effet de premier rang, et s'il vient de la touche d'une attaque critique. */
interface EffetTranche {
  effect: EffectNode;
  critical: boolean;
}

/** V4-120 — remplace chaque attaque de premier rang par la branche que le verdict donne. */
function suivreLeVerdict(effects: readonly EffectNode[], verdict: AttackVerdict): EffetTranche[] {
  return effects.flatMap((e): EffetTranche[] => {
    if (e.action !== "attack") return [{ effect: e, critical: false }];
    if (verdict.hit === null) return [];
    const branche = verdict.hit ? (e.on_hit ?? []) : (e.on_miss ?? []);
    return branche.map((b) => ({ effect: b, critical: verdict.hit === true && verdict.critical }));
  });
}

/** V4-104 : le critique double les dés des dégâts d'une branche, sous-branches de sauvegarde comprises. */
function critEffects(effects: readonly EffectNode[]): EffectNode[] {
  return effects.map((e): EffectNode => {
    if (e.action === "deal_damage") return { ...e, amount: doubleDiceCounts(e.amount) };
    if (e.action === "saving_throw") return { ...e, ...(e.on_fail ? { on_fail: critEffects(e.on_fail) } : {}), ...(e.on_pass ? { on_pass: critEffects(e.on_pass) } : {}) };
    if (e.action === "hp_threshold") return { ...e, ...(e.on_under ? { on_under: critEffects(e.on_under) } : {}), ...(e.on_over ? { on_over: critEffects(e.on_over) } : {}) };
    return e;
  });
}

function aDesDes(f: FormulaNode): boolean {
  switch (f.op) {
    case "dice":
      return true;
    case "num":
    case "ref":
      return false;
    default:
      return f.args.some(aDesDes);
  }
}

function memeArbre(a: FormulaNode, b: FormulaNode): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** Remplace dans `f` chaque sous-arbre identique à `motif` par le nombre `valeur`. */
function remplacer(f: FormulaNode, motif: FormulaNode, valeur: number): FormulaNode {
  if (memeArbre(f, motif)) return { op: "num", value: valeur };
  switch (f.op) {
    case "num":
    case "ref":
      return f;
    case "dice":
      return f;
    case "min":
    case "max":
      return { ...f, args: f.args.map((x) => remplacer(x, motif, valeur)) };
    case "floor":
    case "ceil":
    case "round":
      return { ...f, args: [remplacer(f.args[0], motif, valeur)] };
    default:
      return { ...f, args: [remplacer(f.args[0], motif, valeur), remplacer(f.args[1], motif, valeur)] };
  }
}

type Montant = Extract<EffectNode, { action: "deal_damage" | "heal" | "temp_hp" }>;

function estMontant(e: EffectNode): e is Montant {
  return e.action === "deal_damage" || e.action === "heal" || e.action === "temp_hp";
}

/** Les montants de la liste, dans l'ordre de lecture (l'échec avant la réussite) ; jamais sous une attaque, qui se lance par cible. */
function montants(effects: readonly EffectNode[], out: Montant[] = []): Montant[] {
  for (const e of effects) {
    // V4-247 (Glas) : un montant qui dépend de la cible (blessée ou non) se lance par cible, jamais figé d'avance.
    if (e.action === "deal_damage" && e.amount_if_wounded !== undefined) continue;
    if (estMontant(e)) out.push(e);
    else if (e.action === "saving_throw") {
      montants(e.on_fail ?? [], out);
      montants(e.on_pass ?? [], out);
    } else if (e.action === "hp_threshold") {
      // V4-151 : les 12d12 du Mot de pouvoir mortel se lancent une fois pour les deux cibles du Verbe de la création.
      montants(e.on_under ?? [], out);
      montants(e.on_over ?? [], out);
    }
  }
  return out;
}

function cleDeMontant(e: Montant): string {
  return `${e.action}:${e.action === "deal_damage" ? (e.damage_type ?? "") : ""}`;
}

/** Applique `f` à chaque montant de la liste (branches de sauvegarde comprises, jamais sous une attaque). */
function surLesMontants(effects: readonly EffectNode[], f: (m: Montant) => Montant): EffectNode[] {
  return effects.map((e): EffectNode => {
    if (estMontant(e)) return f(e);
    if (e.action === "saving_throw") return { ...e, ...(e.on_fail ? { on_fail: surLesMontants(e.on_fail, f) } : {}), ...(e.on_pass ? { on_pass: surLesMontants(e.on_pass, f) } : {}) };
    if (e.action === "hp_threshold") return { ...e, ...(e.on_under ? { on_under: surLesMontants(e.on_under, f) } : {}), ...(e.on_over ? { on_over: surLesMontants(e.on_over, f) } : {}) };
    return e;
  });
}

/**
 * V4-120 — lance une fois les dés de chaque montant et fige les totaux dans la
 * liste. Le premier montant d'un effet et d'un type qui porte encore des dés est
 * lancé ; partout où sa formule revient à l'identique sous ce même effet et ce
 * même type (la moitié d'une sauvegarde réussie), elle devient son total.
 */
function figerLesDes(tranche: readonly EffetTranche[], lancer: SharedDiceRoller): EffectNode[] {
  let index = 0;
  return tranche.map(({ effect, critical }) => {
    let liste: EffectNode[] = [effect];
    for (;;) {
      const prochain = montants(liste).find((m) => aDesDes(m.amount));
      if (!prochain) return liste[0]!;
      const motif = prochain.amount;
      const cle = cleDeMontant(prochain);
      const total = lancer(motif, { action: prochain.action, damageType: prochain.action === "deal_damage" ? prochain.damage_type : undefined, critical, index: index++ });
      liste = surLesMontants(liste, (m) => (cleDeMontant(m) === cle ? { ...m, amount: remplacer(m.amount, motif, total) } : m));
    }
  });
}

/**
 * V4-197 (Châtiment d'exaltation) — partager un total de PV temporaires entre des cibles : les parts choisies, dans
 * l'ordre des cibles, chacune bornée par ce qui reste (une cible sans part ne reçoit rien) ; sans parts, des parts
 * égales, le reste aux premières cibles.
 */
export function partagerLesPv(total: number, cibles: readonly string[], parts?: Readonly<Record<string, number>>): number[] {
  const n = cibles.length;
  if (n === 0) return [];
  if (!parts) return cibles.map((_, k) => Math.floor(total / n) + (k < total % n ? 1 : 0));
  let reste = Math.max(0, Math.floor(total));
  return cibles.map((c) => {
    const part = Math.min(reste, Math.max(0, Math.floor(parts[c] ?? 0)));
    reste -= part;
    return part;
  });
}

/** V4-118 (H4) : des dégâts à réserve. */
function estUneReserve(e: EffectNode): e is Extract<EffectNode, { action: "deal_damage" }> {
  return e.action === "deal_damage" && e.pool === true;
}

/** V4-118 (H4) — une réserve de dégâts lancée : son total, son plafond par cible, la part de chaque cible. */
export interface ReserveDeDegats {
  total: number;
  plafond: number | null;
  parts: Record<string, number>;
  damage_type?: string;
}

/**
 * V4-118 (H4) — comment le lanceur répartit une réserve : des parts choisies
 * (la table, après le jet), une cible servie d'abord (« tout sur le chef »,
 * « le plus sur le chef » : la phrase du solo), ou des parts égales.
 */
export type Repartition = { parts: Readonly<Record<string, number>> } | { priorite: string } | { egal: true };

/** Des parts égales, le reste aux premières ; chacune bornée par le plafond. */
function partsEgales(reserve: number, cibles: readonly string[], plafond: number | null): Map<string, number> {
  const n = cibles.length;
  return new Map(cibles.map((c, i) => [c, Math.min(plafond ?? Infinity, Math.floor(reserve / n) + (i < reserve % n ? 1 : 0))]));
}

/**
 * V4-118 (H4) — répartir une réserve de dégâts entre des cibles. Ce qui
 * n'est pas distribué est perdu ; aucune part ne passe le plafond.
 * - Parts choisies : dans l'ordre des cibles, chacune bornée par ce qui reste ;
 *   une cible sans part ne prend rien.
 * - Une cible d'abord : elle prend tout ce qu'elle peut, les autres se
 *   partagent le reste à parts égales.
 * - À parts égales : le reste de la division aux premières cibles.
 * - Par défaut : avec un plafond, chaque cible prend au plus le plafond, dans
 *   l'ordre ; sans plafond, à parts égales.
 */
export function repartirDesDegats(reserve: number, cibles: readonly string[], plafond: number | null, repartition?: Repartition): Map<string, number> {
  const total = Math.max(0, Math.floor(reserve));
  if (cibles.length === 0) return new Map();
  if (repartition && "priorite" in repartition && cibles.includes(repartition.priorite)) {
    const premiere = Math.min(total, plafond ?? Infinity);
    const autres = cibles.filter((c) => c !== repartition.priorite);
    const reste = autres.length > 0 ? partsEgales(total - premiere, autres, plafond) : new Map<string, number>();
    return new Map(cibles.map((c) => [c, c === repartition.priorite ? premiere : (reste.get(c) ?? 0)]));
  }
  if ((repartition && "egal" in repartition) || (!repartition && plafond === null) || (repartition && "priorite" in repartition)) return partsEgales(total, cibles, plafond);
  let reste = total;
  const out = new Map<string, number>();
  for (const cible of cibles) {
    const voulu = repartition && "parts" in repartition ? (repartition.parts[cible] ?? 0) : (plafond ?? 0);
    const part = Math.min(reste, plafond ?? Infinity, Math.max(0, Math.floor(voulu)));
    reste -= part;
    out.set(cible, part);
  }
  return out;
}

/**
 * V4-118 (H4) — des parts envoyées par une personne (la table) sont-elles
 * permises ? Des entiers positifs, pour les cibles de la réserve seulement,
 * chacune sous le plafond, leur somme sous le total. Une part absente vaut 0.
 */
export function partsPermises(reserve: Pick<ReserveDeDegats, "total" | "plafond">, cibles: readonly string[], parts: Readonly<Record<string, number>>): boolean {
  let somme = 0;
  for (const [cible, part] of Object.entries(parts)) {
    if (!cibles.includes(cible) || !Number.isInteger(part) || part < 0) return false;
    if (reserve.plafond !== null && part > reserve.plafond) return false;
    somme += part;
  }
  return somme <= reserve.total;
}
