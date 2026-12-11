import type { Rng } from "../dice/rng";
import { evaluate } from "../formula/evaluate";
import type { FormulaNode } from "../formula/ast";
import type { DurableEffect } from "../schemas/rule-blocks/effectVocabulary";
import { instantiateDurableEffect, type ActiveDurableEffect } from "./durableEffects";
import { figerPeriodiques, figerZone } from "./zones";
import { resolveEffectList, type EffectNode, type ResolvedEffect, type TriggerContext } from "./triggers";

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

export type EffectListRefusal = "unknown_effect" | "invalid_formula";

export type EffectListResult =
  | { ok: true; effects: ResolvedEffect[]; applied: ActiveDurableEffect[] }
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
  /** V4-108 : les créatures que le lanceur désigne pour qu'une zone les épargne (Esprits gardiens), en clés de porteur. */
  spared?: readonly string[];
}): EffectListResult {
  try {
    const refs = p.ctx.actors[p.actorId]?.numbers ?? {};
    const fired = { event: "spell_cast" as const, subject: p.actorId };
    const effects: ResolvedEffect[] = [];
    for (const cible of p.targetIds) {
      const lies = bindActors(p.effects, { self: p.actorId, target: cible });
      try {
        effects.push(...resolveEffectList(lies, p.ctx, fired, p.rng));
      } catch (err) {
        throw new Refus("invalid_formula", err instanceof Error ? err.message : String(err));
      }
    }

    const applied: ActiveDurableEffect[] = [];
    for (const e of effects) {
      if (e.action !== "apply_effect") continue;
      const def = p.durableEffects.find((d) => d.id === e.effect);
      if (!def) throw new Refus("unknown_effect", e.effect);
      // V3.1-195 : le DD du JS répété se calcule ICI, avec les nombres de la source, et se fige.
      const repeatSaveDc = def.repeat_save ? nombre(def.repeat_save.dc, refs, p.rng) : undefined;
      // V3.1-163 (ADR 0101) : les valeurs du jeton aussi (le dé du barde, selon le niveau du barde).
      const tokenValues = def.token?.values ? Object.fromEntries(Object.entries(def.token.values).map(([k, f]) => [k, nombre(f, refs, p.rng)])) : undefined;
      // V4-108 : la zone et l'effet de chaque tour se figent aussi (DD du lanceur, niveau d'emplacement) ; les dés restent des dés.
      let zone: ReturnType<typeof figerZone> | undefined;
      let periodic: ReturnType<typeof figerPeriodiques> | undefined;
      try {
        zone = def.zone ? figerZone(def.zone, refs, p.spared) : undefined;
        periodic = def.periodic ? figerPeriodiques(def.periodic, refs) : undefined;
      } catch (err) {
        throw new Refus("invalid_formula", err instanceof Error ? err.message : String(err));
      }
      applied.push(
        instantiateDurableEffect(def, {
          bearer: e.who,
          source: p.actorId,
          activationId: p.originId,
          round: p.round,
          currentTurn: p.currentTurn,
          locale: p.locale,
          ...(repeatSaveDc !== undefined ? { repeatSaveDc } : {}),
          ...(tokenValues ? { tokenValues } : {}),
          ...(refs["slot.level"] !== undefined ? { slotLevel: refs["slot.level"] } : {}),
          ...(zone ? { zone } : {}),
          ...(periodic ? { periodic } : {}),
        }),
      );
    }
    return { ok: true, effects, applied };
  } catch (err) {
    if (err instanceof Refus) return { ok: false, reason: err.reason, detail: err.detail };
    throw err;
  }
}
