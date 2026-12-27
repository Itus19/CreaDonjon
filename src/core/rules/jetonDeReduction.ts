import { evaluate } from "../formula/evaluate";
import type { Rng } from "../dice/rng";
import type { Activation } from "../schemas/rule-blocks/playable";
import type { ActiveDurableEffect } from "./durableEffects";

/**
 * V4-197 (Bastion de loi) — un compagnon du solo répond d'office : quand il subit des dégâts, il dépense le jeton
 * qui lui accorde une réduction de dégâts (une activation à déclencheur `damage_against_self` et opération
 * `reduce_damage`), un usage par coup. `activationDe` retrouve l'activation accordée dans la règle de la source.
 * Rend la réduction lancée (jamais plus que les dégâts), l'instance du jeton et le libellé ; sinon `null`.
 */
export function reductionParJeton(
  effets: readonly ActiveDurableEffect[],
  bearers: readonly string[],
  degats: number,
  activationDe: (ruleKey: string, activationId: string) => Activation | undefined,
  rng: Rng,
): { instanceId: string; bearer: string; reduction: number; label: string } | null {
  if (degats <= 0) return null;
  for (const e of effets) {
    if (!bearers.includes(e.bearer) || e.tokenGrants === null || e.tokenUsesLeft <= 0 || !e.ruleKey) continue;
    const a = activationDe(e.ruleKey, e.tokenGrants);
    const t = a?.trigger;
    if (!a || t?.on !== "roll" || t.roll !== "damage" || t.subject !== "damage_against_self") continue;
    const op = (a.roll_operations ?? []).find((o) => o.op === "reduce_damage");
    if (!op || op.op !== "reduce_damage") continue;
    const valeur = Math.max(0, Math.trunc(evaluate(op.formula, { ...(e.tokenValues ?? {}) }, rng, "roll").value));
    return { instanceId: e.instanceId, bearer: e.bearer, reduction: Math.min(degats, valeur), label: e.label };
  }
  return null;
}
