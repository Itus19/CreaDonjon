import type { Rarete } from "../rules/fabricationSrd";
import type { Element } from "./elements";
import { elementDe, poidsDe, type Reglages } from "./proprietes";
import { proprietesDe, type ObjetFait } from "./recette";
import { matiereCourante, TABLES_DU_BUTIN, type TablesDuButin } from "./tables";

/**
 * V4-402 (specs/butin-procedural.md §6, ADR 0218) — la rareté d'un objet assemblé, ses liens et sa capacité employée. Rien n'est gardé (règle 16) : tout se compte d'après le fonds. Fonctions PURES.
 */

/** Le premier point de chaque cran de rareté. */
const SEUILS: readonly (readonly [Rarete, number])[] = [["legendary", 15], ["very_rare", 10], ["rare", 6], ["uncommon", 3], ["common", 1]];

/** Un objet se lie (harmonisation) à partir de ce poids. */
export const POIDS_A_LIER = 6;

export const rareteDuPoids = (points: number): Rarete | null => SEUILS.find(([, seuil]) => points >= seuil)?.[0] ?? null;

type Recette = Pick<ObjetFait, "props" | "flaws" | "gem">;

/** La somme des poids bruts : ni accord ni défauts. Une propriété que le fonds ne connaît plus ne pèse rien. */
export function poidsDeMagie(made: Recette, tables: TablesDuButin = TABLES_DU_BUTIN): number {
  return proprietesDe(made).reduce((n, p) => {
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

/** V4-402 : combien de liens prend une ligne liée du sac : un, ou deux si l'objet assemblé est lourd à l'âme. */
export const poidsDuLien = (ligne: { made?: ObjetFait | undefined }): number => (ligne.made ? Math.max(1, liensDe(ligne.made)) : 1);

const elementsDeLaGemme = (g: NonNullable<ObjetFait["gem"]>, tables: TablesDuButin): Element[] => [tables.gemmes.get(g.kind)?.element ?? []].flat();

/**
 * Ce que les propriétés prennent de la capacité : une propriété accordée à la matière compte un point de moins, un
 * défaut rend les siens, un éveil ne prend rien. V4-430 : la magie d'une gemme s'accorde à sa pierre.
 */
export function capaciteEmployee(made: ObjetFait, base: string, tables: TablesDuButin = TABLES_DU_BUTIN): number {
  const affinites = (tables.matieres.get(made.material) ?? tables.matieres.get(matiereCourante(base))!).affinity;
  const accord = (p: { key: string; set?: Reglages }, affinites: readonly Element[]) => {
    const lue = tables.proprietes.get(p.key);
    const element = lue && elementDe(lue, p.set);
    return lue ? Math.max(0, poidsDe(lue, p.set) - (element && affinites.includes(element) ? 1 : 0)) : 0;
  };
  const pris = (made.props ?? []).reduce((n, p) => n + (p.awakened ? 0 : accord(p, affinites)), 0) + (made.gem?.prop ? accord(made.gem.prop, elementsDeLaGemme(made.gem, tables)) : 0);
  const rendus = (made.flaws ?? []).reduce((n, d) => n + (tables.defauts.get(d.key)?.gives ?? 0), 0);
  return Math.max(0, pris - rendus);
}
