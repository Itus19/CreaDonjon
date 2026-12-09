import { evaluate } from "../formula/evaluate";
import type { FormulaNode } from "../formula/ast";
import type { Rng } from "../dice/rng";

/**
 * V4-56 — le « tableau soigné » des usages d'une aptitude (esquisse A de
 * l'auteur) : le maximum d'une ressource, niveau par niveau, quand il ne
 * dépend que du niveau (`level`, `class.level`) et du bonus de maîtrise.
 * Une formule qui lit autre chose (une caractéristique, une colonne de la
 * progression de classe) ne se tabule pas ici : la fiche montre la formule.
 * Les colonnes de classe viendront avec la fiche de classe (V4-57).
 */

const SANS_DE: Rng = {
  nextInt() {
    throw new Error("un maximum ne lance pas de dé");
  },
};

const NIVEAUX = Array.from({ length: 20 }, (_, i) => i + 1);
const REFS_DU_NIVEAU = new Set(["level", "class.level", "proficiency"]);

/** La formule ne lit-elle que le niveau et la maîtrise, sans dé ? */
function neLitQueLeNiveau(n: FormulaNode): boolean {
  switch (n.op) {
    case "num":
      return true;
    case "ref":
      return REFS_DU_NIVEAU.has(n.name);
    case "dice":
      return false;
    default:
      return n.args.every(neLitQueLeNiveau);
  }
}

/** Les paliers où le maximum change, du niveau 1 à 20. `null` : la formule lit autre chose que le niveau. */
export function usagesParNiveau(max: FormulaNode, depuis = 1): { level: number; value: number }[] | null {
  if (!neLitQueLeNiveau(max)) return null;
  const lignes: { level: number; value: number }[] = [];
  for (const level of NIVEAUX) {
    if (level < depuis) continue;
    const value = Math.floor(evaluate(max, { level, "class.level": level, proficiency: 2 + Math.floor((level - 1) / 4) }, SANS_DE, "average").value);
    if (lignes.length === 0 || lignes[lignes.length - 1]!.value !== value) lignes.push({ level, value });
  }
  return lignes.length > 1 ? lignes : null;
}
