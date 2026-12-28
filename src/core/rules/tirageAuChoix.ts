import { effectBranches, type EffectNode, type ResolvedEffect } from "./triggers";

/**
 * V4-197 (Chaos maîtrisé) — le double tirage d'une table : deux dés lancés par le serveur, l'un gardé au choix.
 * `choixEnAttente` lit, dans ce qu'une activation vient de résoudre, la table qui attend ce choix ; `tableNommee`
 * retrouve, dans la liste de l'activation, la table à rejouer avec le dé gardé (`TriggerContext.tableChoices`).
 */
export interface ChoixDeTable {
  label: string;
  tirages: [{ valeur: number; entree: string | null }, { valeur: number; entree: string | null }];
}

export function choixEnAttente(resolved: readonly ResolvedEffect[]): ChoixDeTable | null {
  for (const e of resolved) {
    if (e.action !== "roll_table" || !e.choice) continue;
    const [a, b] = e.choice.rolls;
    const [ea, eb] = e.choice.entries;
    return { label: e.label, tirages: [{ valeur: a, entree: ea }, { valeur: b, entree: eb }] };
  }
  return null;
}

/** La table de ce libellé dans la liste, à toute profondeur (une table dans l'entrée d'une autre) ; `null` si aucune. */
export function tableNommee(effects: readonly EffectNode[], label: string): Extract<EffectNode, { action: "roll_table" }> | null {
  for (const e of effects) {
    if (e.action === "roll_table" && e.label === label) return e;
    const dedans = tableNommee(effectBranches(e).flat(), label);
    if (dedans) return dedans;
  }
  return null;
}

/** Le dé gardé est-il l'un des deux tirés ? (Le client ne choisit jamais une face : règle 8.) */
export function tirageGardeValide(choix: ChoixDeTable, valeur: number): boolean {
  return choix.tirages.some((t) => t.valeur === valeur);
}
