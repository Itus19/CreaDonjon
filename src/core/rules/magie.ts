import type { RuleResource } from "../schemas/rule-blocks/playable";
import type { CatalogueDeCompetences, LecteurDeCompetences } from "./competences";
import { pointsParNiveauDeCanalisation, type DonsPortes } from "./dons";

/**
 * V5-30 (`specs/regles-sans-classes.md` §7.1) — le puits intérieur : la
 * réserve de points de qui canalise, quand la magie vient du monde. C'est une
 * ressource ordinaire (brique A2), déclarée par la fiche de la compétence qui
 * tient le rôle `channeling` ; ses formules lisent le niveau de cette
 * compétence. Ni le nombre de points ni leur retour ne sont dans le code.
 * Module PUR.
 */

/** Ce qu'un don ajoute par niveau s'ajoute au maximum que dit la fiche, jamais sous zéro. */
const avecLesDons = (r: RuleResource, parNiveau: number): RuleResource =>
  parNiveau === 0 ? r : { ...r, max: { op: "add", args: [r.max, { op: "mul", args: [{ op: "ref", name: "class.level" }, { op: "num", value: parNiveau }] }] } };

/** Les réserves des compétences qui canalisent, avec le niveau que lisent leurs formules ; vide pour qui n'a jamais canalisé. */
export function puitsInterieur(catalogue: CatalogueDeCompetences, l: Pick<LecteurDeCompetences, "propres">, dons: DonsPortes): { key: string; niveau: number; resources: RuleResource[] }[] {
  const parNiveau = pointsParNiveauDeCanalisation(dons);
  return catalogue.flatMap((c) => {
    const niveau = c.roles?.includes("channeling") ? (l.propres[c.key] ?? 0) : 0;
    return niveau > 0 && c.resources?.length ? [{ key: c.key, niveau, resources: c.resources.map((r) => avecLesDons(r, parNiveau)) }] : [];
  });
}

/** Un sort d'un point ne coûte plus rien quand les deux compétences qui le font ont atteint ce niveau (§7.3). */
const NIVEAU_DU_SORT_GRATUIT = 5;
/** Ce qu'on paie d'un sort de ce coût, d'après les niveaux de ce qui le compose. */
export const pointsAPayer = (cout: number, niveaux: readonly number[]): number => (cout <= 1 && niveaux.length > 0 && niveaux.every((n) => n >= NIVEAU_DU_SORT_GRATUIT) ? 0 : cout);

/** Parmi les ressources d'une fiche, celle qui tient ses points de magie ; `null` : elle n'a jamais canalisé. */
export function ressourceQuiCanalise<R extends { key: string }>(catalogue: CatalogueDeCompetences, resources: readonly R[]): R | null {
  const cles = new Set(catalogue.filter((c) => c.roles?.includes("channeling")).flatMap((c) => (c.resources ?? []).map((r) => r.key)));
  return resources.find((x) => cles.has(x.key)) ?? null;
}
