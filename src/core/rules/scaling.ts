import type { FormulaNode } from "../formula/ast";
import { formatFormulaNode } from "../formula/format";
import { evaluate } from "../formula/evaluate";
import { parseFormula } from "../formula/parser";
import type { EffectsBlockData, ScalingBlockData } from "../schemas/rule-blocks/blocks";
import { spellSummary } from "./spellCast";

/**
 * Engendre la table complete de paliers a partir d'un bloc scaling
 * (specs/regles-blocs.md §6). Si `table` est deja presente (cas de
 * l'import SRD : la source enumere deja chaque palier), elle prime telle
 * quelle. Sinon, `rule.per_step` est cumule depuis `base` jusqu'a
 * `maxLevel` sur `baseFormula`.
 *
 * Resoudre `rule.target` (un chemin vers un autre bloc de la meme entree,
 * par exemple le `formula` d'un effet) est la responsabilite de l'appelant :
 * cette fonction ne connait qu'un bloc a la fois, jamais l'ensemble d'une
 * fiche. Sans `baseFormula`, il n'y a rien a engendrer — table vide plutot
 * qu'une erreur, une fiche de regle ne doit jamais planter a l'affichage.
 */
export function generateScalingTable(
  data: ScalingBlockData,
  maxLevel: number,
  baseFormula?: FormulaNode
): Record<string, string> {
  if (data.table) return data.table;
  if (!data.rule || !baseFormula) return {};

  const table: Record<string, string> = {};
  let current = baseFormula;
  for (let level = data.base; level <= maxLevel; level++) {
    if (level > data.base) {
      current = combine(current, data.rule.per_step);
    }
    table[String(level)] = formatFormulaNode(current);
  }
  return table;
}

/**
 * Resout `rule.target` vers la formule qu'il designe dans le bloc effects
 * de la meme entree — la seule forme de cible reellement necessaire
 * aujourd'hui (specs/regles-blocs.md §6 illustre "effects.e1.damage.formula",
 * mais zEffectsBlockData reste plat : `formula` est un champ direct de
 * l'effet, pas niche sous "damage"). Un resolveur de chemin generique
 * n'a pas de second cas concret a couvrir pour l'instant — regle des trois.
 */
export function resolveScalingTarget(
  target: string,
  effectsBlockData: EffectsBlockData | undefined
): FormulaNode | undefined {
  if (!effectsBlockData) return undefined;
  // V4-55 : la charge d'effets v2 n'a plus d'identifiant par effet ; `effects.*` désigne sa formule principale.
  if (target.split(".")[0] !== "effects") return undefined;
  return spellSummary(effectsBlockData).formula ?? undefined;
}

/**
 * Formule de degats resolue a un palier donne (emplacement pour un sort a
 * emplacement, niveau de personnage pour un tour de magie — meme cle que
 * celle reellement envoyee au serveur au clic, cf. `castSpell`) — partagee
 * entre le serveur (`castSpell`, degats effectivement lances) et le client
 * (bouton de degats de l'onglet Actions, formule affichee AVANT le clic) :
 * une seule implementation, jamais un calcul client qui pourrait diverger
 * du jet reellement effectue.
 */
export function resolveScaledFormulaText(
  scalingData: ScalingBlockData,
  level: number,
  effectsData: EffectsBlockData | undefined,
  baseFormula: FormulaNode
): string {
  const target = scalingData.rule?.target ? resolveScalingTarget(scalingData.rule.target, effectsData) : baseFormula;
  const table = generateScalingTable(scalingData, level, target ?? baseFormula);
  // V4-166 : une table à paliers (sort mineur : 1, 5, 11, 17) vaut jusqu'au palier suivant ; on lit le plus haut atteint.
  const atteint = Object.keys(table).map(Number).filter((n) => Number.isFinite(n) && n <= level).sort((a, b) => b - a)[0];
  return atteint !== undefined ? table[String(atteint)]! : formatFormulaNode(baseFormula);
}

/**
 * V4-166 — le niveau qui fait monter un sort : celui du personnage pour un
 * bloc sur l'axe `character_level` (un sort mineur, lancé « au niveau 0 »),
 * sinon celui du lancer (l'emplacement).
 */
export function niveauDeMontee(scalingData: Pick<ScalingBlockData, "axis"> | undefined, niveauDuLancer: number, niveauDuPersonnage: number): number {
  return scalingData?.axis === "character_level" ? niveauDuPersonnage : niveauDuLancer;
}

/**
 * Fusionne deux termes quand c'est arithmetiquement fidele de le faire
 * (memes des, ou deux nombres) : "8d6" + "1d6" par palier doit s'afficher
 * "9d6", pas "8d6 + 1d6 + 1d6...". Sans point commun, addition explicite.
 */
function combine(a: FormulaNode, b: FormulaNode): FormulaNode {
  if (a.op === "dice" && b.op === "dice" && typeof a.count === "number" && typeof b.count === "number" && typeof a.faces === "number" && a.faces === b.faces && !a.keep && !b.keep) {
    return { op: "dice", count: a.count + b.count, faces: a.faces };
  }
  if (a.op === "num" && b.op === "num") {
    return { op: "num", value: a.value + b.value };
  }
  return { op: "add", args: [a, b] };
}

/** Une ligne du « tableau soigné » de montée en puissance (V4-55, choix de l'auteur). */
export type ScalingTableRow = { level: number; value: string; added: string | null; average: number | null };

/** Les dés d'une formule réduite à `NdF` ou `NdF + constante`, sinon null. */
function simpleDice(text: string): { count: number; faces: number; flat: number } | null {
  const m = /^\s*(\d+)d(\d+)\s*(?:([+-])\s*(\d+))?\s*$/i.exec(text);
  if (!m) return null;
  return { count: Number(m[1]), faces: Number(m[2]), flat: m[3] ? Number(`${m[3]}${m[4]}`) : 0 };
}

function averageOf(text: string): number | null {
  try {
    // La moyenne n'appelle aucun hasard : le générateur n'est jamais lu en mode "average".
    return evaluate(parseFormula(text), {}, { nextInt: () => 0 }, "average").value;
  } catch {
    // catch-attendu : une valeur de palier en texte libre (« 3 cibles ») n'a pas de moyenne ; la colonne reste vide.
    return null;
  }
}

/**
 * Les paliers d'un bloc `scaling`, triés, avec ce que chaque palier ajoute au
 * précédent (en dés quand seuls les dés changent, sinon l'écart de moyenne)
 * et la moyenne. Lu par la fiche du wiki.
 */
export function scalingTableRows(table: Readonly<Record<string, string>>): ScalingTableRow[] {
  const sorted = Object.entries(table).sort(([a], [b]) => Number(a) - Number(b));
  return sorted.map(([level, value], i) => {
    const average = averageOf(value);
    const prev = i > 0 ? sorted[i - 1]![1] : null;
    let added: string | null = null;
    if (prev !== null) {
      const a = simpleDice(prev);
      const b = simpleDice(value);
      if (a && b && a.faces === b.faces && a.flat === b.flat && b.count > a.count) added = `+${b.count - a.count}d${b.faces}`;
      else {
        const pa = averageOf(prev);
        if (pa !== null && average !== null && average !== pa) {
          const d = Math.round((average - pa) * 10) / 10;
          added = d > 0 ? `+${d}` : String(d);
        }
      }
    }
    return { level: Number(level), value, added, average };
  });
}
