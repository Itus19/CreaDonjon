import { formatFormulaNode, type FormulaNode } from "@/src/core/formula";

/**
 * V4-117 (esquisse A) — les formules d'un profil de créature convoquée, lues
 * par une personne : « 14 + niv. », « 50 + 10 × (niv. − 5) », « ⌊niv. / 2⌋ ».
 * Les nombres du lanceur gardent leur nom (« votre bonus d'attaque des
 * sorts »), fournis par l'appelant depuis `messages/`.
 */
export interface MotsDuProfil {
  niv: string;
  refs: Readonly<Record<string, string>>;
}

export function texteFormuleProfil(node: FormulaNode, mots: MotsDuProfil): string {
  return formatFormulaNode(node)
    .replace(/floor\(([^()]*(?:\([^()]*\)[^()]*)*)\)/g, "⌊$1⌋")
    .replace(/\{slot\.level\}/g, mots.niv)
    .replace(/\{([^}]+)\}/g, (_, nom: string) => mots.refs[nom] ?? nom)
    .replace(/ \* /g, " × ")
    .replace(/ - /g, " − ");
}

/** Une formule de dégâts au niveau choisi : `slot.level` devient le nombre, le reste reste lisible (« 1d6 + 4 + 6 »). */
export function formuleAuNiveau(node: FormulaNode, niveau: number, mots: MotsDuProfil): string {
  return texteFormuleProfil(remplacerNiveau(node, niveau), mots);
}

function remplacerNiveau(node: FormulaNode, niveau: number): FormulaNode {
  switch (node.op) {
    case "ref":
      return node.name === "slot.level" ? { op: "num", value: niveau } : node;
    case "num":
      return node;
    case "dice":
      return {
        ...node,
        count: typeof node.count === "number" ? node.count : remplacerNiveau(node.count, niveau),
        faces: typeof node.faces === "number" ? node.faces : remplacerNiveau(node.faces, niveau),
      };
    case "min":
    case "max":
      return { op: node.op, args: node.args.map((a) => remplacerNiveau(a, niveau)) };
    case "floor":
    case "ceil":
    case "round":
      return { op: node.op, args: [remplacerNiveau(node.args[0], niveau)] };
    default:
      return { op: node.op, args: [remplacerNiveau(node.args[0], niveau), remplacerNiveau(node.args[1], niveau)] };
  }
}
