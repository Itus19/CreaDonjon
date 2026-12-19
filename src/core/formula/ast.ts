export interface DiceKeepSpec {
  mode: "kh" | "kl";
  count: number;
}

/**
 * V4-195 (Éruption ensorcelée) — chaque dé tombé sur `on` en ajoute un autre,
 * qui peut lui-même exploser, jamais plus de `max` dés ajoutés en tout
 * (`max` : un nombre, ou une formule sans dé comme `{spell_ability_mod}`).
 * Absent du langage écrit : seulement dans les données (JSON).
 */
export interface DiceExplodeSpec {
  on: number;
  max: number | FormulaNode;
}

/**
 * Arbre syntaxique d'une formule. Parse une fois a la saisie, jamais
 * re-parse a chaque evaluation (SCHEMA.md §20.2).
 */
export type FormulaNode =
  | { op: "num"; value: number }
  /**
   * V3.1-155 (ADR 0074) : `count` et `faces` sont un nombre, ou une formule
   * sans dé (`ceil({class.level} / 2)d6`, `1d{column.x}`). `keep` n'existe
   * qu'avec un nombre de dés fixe.
   */
  | { op: "dice"; count: number | FormulaNode; faces: number | FormulaNode; keep?: DiceKeepSpec; explode?: DiceExplodeSpec }
  | { op: "ref"; name: string }
  | { op: "add"; args: [FormulaNode, FormulaNode] }
  | { op: "sub"; args: [FormulaNode, FormulaNode] }
  | { op: "mul"; args: [FormulaNode, FormulaNode] }
  | { op: "div"; args: [FormulaNode, FormulaNode] }
  | { op: "min"; args: FormulaNode[] }
  | { op: "max"; args: FormulaNode[] }
  | { op: "floor"; args: [FormulaNode] }
  | { op: "ceil"; args: [FormulaNode] }
  | { op: "round"; args: [FormulaNode] };
