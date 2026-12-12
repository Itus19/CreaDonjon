import type { FormulaNode } from "./ast";

/**
 * V4-171 (Guérison suprême) — chaque dé de la formule vaut son maximum : un
 * `XdY` devient `X × Y` (`XdYkhN`, les N gardés : `N × Y`). Les bonus fixes
 * ne bougent pas. Partagé par le soin d'un sort (`castSpell`) et celui d'une
 * activation (`planActivation`) : une seule définition du « dé au maximum ».
 */
export function maxDiceCounts(node: FormulaNode): FormulaNode {
  switch (node.op) {
    case "dice": {
      const faces: FormulaNode = typeof node.faces === "number" ? { op: "num", value: node.faces } : node.faces;
      const lances: FormulaNode = typeof node.count === "number" ? { op: "num", value: node.count } : node.count;
      // Les dés gardés seuls comptent (2d20kh1 : un d20) ; jamais plus que les dés lancés.
      const count: FormulaNode = node.keep ? { op: "min", args: [lances, { op: "num", value: node.keep.count }] } : lances;
      return { op: "mul", args: [count, faces] };
    }
    case "num":
    case "ref":
      return node;
    case "add":
    case "sub":
    case "mul":
    case "div":
      return { ...node, args: [maxDiceCounts(node.args[0]), maxDiceCounts(node.args[1])] };
    case "min":
    case "max":
      return { ...node, args: node.args.map(maxDiceCounts) };
    case "floor":
    case "ceil":
    case "round":
      return { ...node, args: [maxDiceCounts(node.args[0])] };
  }
}
