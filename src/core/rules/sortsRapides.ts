import type { ResolvedFeature } from "./sheet";

/**
 * V4-197 (Sorts rapides) — en solo, la phrase demande un sort d'une action « en action Bonus » : une option de
 * lancement de ses règles le permet (`changes.action: "bonus"`, réservée aux sorts d'une action), et la condition
 * de son activation tient (un effet porté, `requires bears_effect`). Rend le libellé de l'option, ou `null`.
 * Pur ; la Métamagie (Sort accéléré) a sa propre lecture.
 */
const EN_BONUS = /\b(en|par une|comme)\s+action\s+bonus\b|\bsort\s+rapide\b/i;

export function optionEnBonusDuSolo(p: {
  features: readonly Pick<ResolvedFeature, "activation">[];
  effetsPortes: readonly string[];
  coutDuSort: string;
  phrase: string;
}): string | null {
  if (p.coutDuSort !== "action" || !EN_BONUS.test(p.phrase)) return null;
  for (const f of p.features) {
    for (const a of f.activation?.activations ?? []) {
      const r = a.requires;
      if (r && !(r.op === "bears_effect" && r.who === "self" && p.effetsPortes.includes(r.key))) continue;
      const o = (a.cast_options ?? []).find((x) => x.changes.action === "bonus" && x.only_action_spells);
      if (o) return o.label.fr ?? Object.values(o.label)[0] ?? o.id;
    }
  }
  return null;
}
