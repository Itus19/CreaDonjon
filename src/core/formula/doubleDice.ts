import type { FormulaNode } from "./ast";

/**
 * Le coup critique double les dés, jamais les bonus fixes (règles 2024).
 * Partagé par le jet de dégâts d'une arme (`action.ts`) et l'effet « jet
 * d'attaque » du vocabulaire commun (`triggers.ts`, V4-104) : une seule
 * définition du critique dans le moteur.
 */
export function doubleDiceCounts(node: FormulaNode): FormulaNode {
  switch (node.op) {
    case "dice":
      // V3.1-155 : un nombre de dés en formule se double aussi (Attaque sournoise au critique).
      return { ...node, count: typeof node.count === "number" ? node.count * 2 : { op: "mul", args: [node.count, { op: "num", value: 2 }] } };
    case "num":
    case "ref":
      return node;
    case "add":
    case "sub":
    case "mul":
    case "div":
      return { ...node, args: [doubleDiceCounts(node.args[0]), doubleDiceCounts(node.args[1])] };
    case "min":
    case "max":
      return { ...node, args: node.args.map(doubleDiceCounts) };
    case "floor":
    case "ceil":
    case "round":
      return { ...node, args: [doubleDiceCounts(node.args[0])] };
  }
}
