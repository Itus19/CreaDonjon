import type { FormulaNode } from "./ast";

/**
 * V3.1-155 (ADR 0074) — lire la forme d'une formule sans l'évaluer : y a-t-il
 * un dé, et quels sont ses termes additifs. Sert à séparer, dans la valeur
 * d'un modificateur, le dé de bonus (lancé à chaque jet) du nombre (sur la fiche).
 */
export function containsDice(n: FormulaNode): boolean {
  switch (n.op) {
    case "dice":
      return true;
    case "num":
    case "ref":
      return false;
    default:
      return n.args.some(containsDice);
  }
}

/** Les termes d'une somme (`1d4 + 1` → [1d4, 1]) ; tout autre nœud est un terme unique. */
export function additiveTerms(n: FormulaNode): FormulaNode[] {
  return n.op === "add" ? [...additiveTerms(n.args[0]), ...additiveTerms(n.args[1])] : [n];
}

/**
 * V4-166 — la même chose sur un texte déjà mis en forme (« 2d8 + {spell_mod} ») : les nombres connus prennent la place
 * de leur référence, un modificateur négatif s'écrit « - 1 » et un zéro disparaît. Une référence inconnue reste écrite.
 */
export function chiffrerLeTexteDeFormule(texte: string, refs: Readonly<Record<string, number>>): string {
  return texte
    .replace(/(\s*[+-]\s*)?\{([a-z_.]+)\}/g, (tout, signe: string | undefined, nom: string) => {
      const v = refs[nom];
      if (v === undefined) return tout;
      if (signe === undefined) return String(v);
      const n = signe.trim() === "-" ? -v : v;
      return n === 0 ? "" : ` ${n < 0 ? "-" : "+"} ${Math.abs(n)}`;
    });
}

/**
 * V4-108 — figer une formule avec des nombres connus (ceux de la source, à la
 * pose d'un effet) : chaque référence devient son nombre, les dés restent des
 * dés (lancés à chaque fois). Une référence inconnue lève une erreur, comme
 * l'évaluation.
 */
export function substituteRefs(n: FormulaNode, refs: Readonly<Record<string, number>>): FormulaNode {
  const cote = (c: number | FormulaNode): number | FormulaNode => (typeof c === "number" ? c : substituteRefs(c, refs));
  switch (n.op) {
    case "num":
      return n;
    case "ref": {
      const v = refs[n.name];
      if (v === undefined) throw new Error(`référence inconnue : ${n.name}`);
      return { op: "num", value: v };
    }
    case "dice":
      return { ...n, count: cote(n.count), faces: cote(n.faces), ...(n.explode ? { explode: { ...n.explode, max: cote(n.explode.max) } } : {}) };
    default:
      return { ...n, args: n.args.map((a) => substituteRefs(a, refs)) } as FormulaNode;
  }
}
