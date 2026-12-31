import type { Rng } from "../dice/rng";
import type { FormulaNode } from "../formula/ast";
import { tirerRecharge } from "./chargesObjet";

/**
 * Recharge des compteurs du personnage au repos (V3.1-113, ADR 0045). Pure.
 * La valeur stockée est le nombre d'utilisations CONSOMMÉES.
 *
 * - `short_rest` : tout rendu au repos court et au repos long.
 * - `short_rest_one` (Rage, Conduit divin, Forme sauvage, Second souffle
 *   en 2024) : UNE rendue au repos court, toutes au repos long.
 * - `long_rest` : tout rendu au repos long ; au repos court, `shortRest` s'il
 *   est dit (la réserve de magie), sinon rien.
 * - `initiative` (V4-109, brique A13) : tout rendu au jet d'Initiative, et à
 *   tout repos (Faveur du destin).
 * - `dawn`, `never` : un repos n'y touche pas.
 */
export type RechargeKind = "short_rest" | "short_rest_one" | "long_rest" | "dawn" | "initiative" | "never";

/** V4-111 (brique A5) : une recharge qui rend un nombre tiré (`recharge_amount`) au lieu de tout. */
export interface RechargeTracker {
  id: string;
  recharge: RechargeKind;
  amount?: FormulaNode;
  /** V5-30 : ce que rend un repos court quand la recharge entière attend le repos long. */
  shortRest?: number;
}

/**
 * V4-111 : un compteur à `amount` ne regagne que le tirage (lancé par `rng`,
 * le serveur), au moment où il aurait tout regagné. Sans `rng`, il revient en entier.
 */
export function rechargeTrackers(
  trackers: readonly RechargeTracker[],
  used: Readonly<Record<string, number>>,
  rest: "short" | "long",
  rng?: Rng
): Record<string, number> {
  const next = { ...used };
  for (const tracker of trackers) {
    const spent = used[tracker.id] ?? 0;
    const rendTout = tracker.recharge === "short_rest" || tracker.recharge === "initiative" || (tracker.recharge === "long_rest" && rest === "long");
    if (rendTout && tracker.amount && rng) {
      if (spent > 0) next[tracker.id] = Math.max(0, spent - tirerRecharge(tracker.amount, rng));
    } else if (tracker.recharge === "short_rest" || tracker.recharge === "initiative") next[tracker.id] = 0;
    else if (tracker.recharge === "short_rest_one") next[tracker.id] = rest === "long" ? 0 : Math.max(0, spent - 1);
    else if (tracker.recharge === "long_rest" && rest === "long") next[tracker.id] = 0;
    else if (tracker.recharge === "long_rest" && tracker.shortRest && spent > 0) next[tracker.id] = Math.max(0, spent - tracker.shortRest);
  }
  return next;
}

/**
 * Ce qu'un repos recharge : les compteurs du bloc `resources` de l'entité, et
 * les ressources que déclarent les règles (briques « ressource » : Inspiration
 * bardique, Magie envoûtante…), qui vivent dans le même `runtime_state.resources`.
 * Sur une même clé, le compteur de l'entité l'emporte.
 */
export function trackersForRest(
  trackers: readonly { id: string; recharge: RechargeKind }[],
  ruleResources: readonly { key: string; recharge: RechargeKind; recharge_amount?: FormulaNode; short_rest_amount?: number }[]
): RechargeTracker[] {
  const ids = new Set(trackers.map((t) => t.id));
  return [
    ...trackers,
    ...ruleResources.filter((r) => !ids.has(r.key)).map((r) => ({ id: r.key, recharge: r.recharge, ...(r.recharge_amount ? { amount: r.recharge_amount } : {}), ...(r.short_rest_amount ? { shortRest: r.short_rest_amount } : {}) })),
  ];
}

/**
 * V4-109 (brique A13) — ce que le jet d'Initiative recharge : les compteurs
 * `initiative`, rendus en entier. Les autres n'y bougent pas : une ressource
 * rendue « en partie » à l'Initiative (Inspiration supérieure) est une
 * activation au déclencheur `initiative`, pas une recharge.
 */
export function rechargeAtInitiative(
  trackers: readonly { id: string; recharge: RechargeKind }[],
  used: Readonly<Record<string, number>>
): Record<string, number> {
  const next = { ...used };
  for (const tracker of trackers) if (tracker.recharge === "initiative" && (used[tracker.id] ?? 0) > 0) next[tracker.id] = 0;
  return next;
}
