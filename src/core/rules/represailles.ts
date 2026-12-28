import type { FormulaNode } from "../formula/ast";
import { evaluate } from "../formula/evaluate";
import { SeededRng } from "../dice/rng";

/**
 * V4-247 (Armure d'Agathys) — les dégâts que rend un porteur touché d'une attaque au corps à corps, lus sur ses effets
 * qui durent (cible `retaliation.melee.<type>`, montant figé à la pose : l'emplacement), tant qu'il lui reste des PV
 * temporaires. Sur la fiche d'un PJ, `characterSheet()` donne la même chose (`retaliation`) ; ceci sert là où la fiche
 * de la cible n'est pas chargée (le coup d'un monstre à la table). Un montant qui n'est pas un nombre fixe est ignoré.
 */
export function represaillesDesEffets(
  effets: readonly { label: string; modifiers: readonly { target: string; op: string; value?: number | FormulaNode }[] }[],
  pvTemporaires: number,
): { type: string; amount: number; label: string }[] {
  if (pvTemporaires <= 0) return [];
  return effets.flatMap((e) =>
    e.modifiers.flatMap((m) => {
      if (!m.target.startsWith("retaliation.melee.") || m.op !== "add" || m.value === undefined) return [];
      const amount = typeof m.value === "number" ? m.value : montantFixe(m.value);
      return amount !== null && amount > 0 ? [{ type: m.target.slice("retaliation.melee.".length), amount, label: e.label }] : [];
    }),
  );
}

function montantFixe(f: FormulaNode): number | null {
  if (JSON.stringify(f).includes('"op":"dice"') || JSON.stringify(f).includes('"op":"ref"')) return null;
  return evaluate(f, {}, new SeededRng(0), "roll").value;
}
