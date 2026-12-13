import type { Ability } from "./abilities";
import type { FormulaNode } from "../formula/ast";
import type { EffectNode } from "./triggers";

/**
 * V4-138 — la sauvegarde qu'une attaque de créature impose à la touche (« Constitution
 * Saving Throw: DC 12… Failure: Poisoned »), lue dans ses effets à la touche pour que la
 * table la demande à la cible comme celle d'un sort. Les dégâts restent des formules :
 * le serveur les lance. `null` : la touche n'impose aucune sauvegarde à DD fixe.
 */
export interface IssueALaTouche {
  degats: { formule: FormulaNode; type: string | null }[];
  etats: string[];
}
export interface SauvegardeALaTouche {
  ability: Ability;
  dc: number;
  echec: IssueALaTouche;
  reussite: IssueALaTouche;
}

function issue(effets: readonly EffectNode[] | undefined): IssueALaTouche {
  const out: IssueALaTouche = { degats: [], etats: [] };
  for (const e of effets ?? []) {
    if (e.action === "deal_damage" && e.who === "target") out.degats.push({ formule: e.amount, type: e.damage_type ?? null });
    else if (e.action === "apply_condition" && e.who === "target") out.etats.push(e.key);
  }
  return out;
}

export function sauvegardeALaTouche(onHit: readonly EffectNode[] | undefined): SauvegardeALaTouche | null {
  const s = (onHit ?? []).find((e): e is Extract<EffectNode, { action: "saving_throw" }> => e.action === "saving_throw" && e.who === "target");
  if (!s || s.dc.op !== "num") return null;
  return { ability: s.ability as Ability, dc: s.dc.value, echec: issue(s.on_fail), reussite: issue(s.on_pass) };
}
