import type { Rarete } from "../rules/fabricationSrd";
import { elementDe, poidsDe } from "./proprietes";
import type { ObjetFait } from "./recette";
import { matiereCourante, TABLES_DU_BUTIN, type TablesDuButin } from "./tables";

/**
 * V4-402 (specs/butin-procedural.md §6, ADR 0218) — la rareté d'un objet assemblé, ses liens et sa capacité employée. Rien n'est gardé (règle 16) : tout se compte d'après le fonds. Fonctions PURES.
 */

/** Le premier point de chaque cran de rareté. */
const SEUILS: readonly (readonly [Rarete, number])[] = [["legendary", 15], ["very_rare", 10], ["rare", 6], ["uncommon", 3], ["common", 1]];

/** Un objet se lie (harmonisation) à partir de ce poids. */
export const POIDS_A_LIER = 6;

export const rareteDuPoids = (points: number): Rarete | null => SEUILS.find(([, seuil]) => points >= seuil)?.[0] ?? null;

type Recette = Pick<ObjetFait, "props" | "flaws">;

/** La somme des poids bruts : ni accord ni défauts. Une propriété que le fonds ne connaît plus ne pèse rien. */
export function poidsDeMagie(made: Recette, tables: TablesDuButin = TABLES_DU_BUTIN): number {
  return (made.props ?? []).reduce((n, p) => {
    const lue = tables.proprietes.get(p.key);
    return lue ? n + poidsDe(lue, p.set) : n;
  }, 0);
}

/** La rareté ; `null` : un objet ordinaire. */
export const rareteDe = (made: Recette, tables: TablesDuButin = TABLES_DU_BUTIN): Rarete | null => rareteDuPoids(poidsDeMagie(made, tables));

/** Combien de liens il occupe : aucun sous le seuil, un, ou deux s'il est lourd à l'âme. */
export function liensDe(made: Recette, tables: TablesDuButin = TABLES_DU_BUTIN): number {
  if (poidsDeMagie(made, tables) < POIDS_A_LIER) return 0;
  return Math.max(1, ...(made.flaws ?? []).map((d) => tables.defauts.get(d.key)?.effects.attunement_cost ?? 1));
}

/**
 * Ce que les propriétés prennent de la capacité : une propriété accordée à la matière compte un point de moins, un
 * défaut rend les siens, un éveil ne prend rien.
 */
export function capaciteEmployee(made: ObjetFait, base: string, tables: TablesDuButin = TABLES_DU_BUTIN): number {
  const affinites = (tables.matieres.get(made.material) ?? tables.matieres.get(matiereCourante(base))!).affinity;
  const pris = (made.props ?? []).reduce((n, p) => {
    const lue = tables.proprietes.get(p.key);
    if (!lue || p.awakened) return n;
    const element = elementDe(lue, p.set);
    return n + Math.max(0, poidsDe(lue, p.set) - (element && affinites.includes(element) ? 1 : 0));
  }, 0);
  const rendus = (made.flaws ?? []).reduce((n, d) => n + (tables.defauts.get(d.key)?.gives ?? 0), 0);
  return Math.max(0, pris - rendus);
}
