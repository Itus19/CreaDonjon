import type { CatalogueDeCompetences, LecteurDeCompetences } from "./competences";

/**
 * V5-50 (`specs/regles-sans-classes.md` §6) — le niveau auquel une personne se
 * compare aux tables du SRD : le budget d'une rencontre, les points d'une
 * quête, le chapitre dû. Avec des classes, leur somme. Sans classe, la moyenne
 * de sa meilleure façon de se battre (une arme, les mains nues, la
 * Canalisation) et de sa Vigueur, de 1 à 20 : au banc de combats, une épée de 7
 * et une Vigueur de 5 tiennent comme un personnage de niveau 6 *(choix maison)*.
 * Ce n'est pas un niveau de la fiche : rien ne s'y débloque.
 */
export const NIVEAU_AU_PLUS = 20;

export const sommeDesClasses = (classes: readonly { level: number }[]): number => classes.reduce((n, c) => n + c.level, 0);

export function niveauDePersonnage(classes: readonly { level: number }[], sansClasse?: { catalogue: CatalogueDeCompetences; lecteur: Pick<LecteurDeCompetences, "lire" | "fond"> } | null): number {
  if (!sansClasse) return Math.max(1, sommeDesClasses(classes));
  const { catalogue, lecteur } = sansClasse;
  const combat = catalogue.filter((c) => (c.weapons?.length ?? 0) > 0 || c.roles?.some((r) => r === "unarmed" || r === "channeling"));
  const meilleure = Math.max(0, ...combat.map((c) => lecteur.lire(c.key).level));
  return Math.min(NIVEAU_AU_PLUS, Math.max(1, Math.round((meilleure + lecteur.fond("vigor").level) / 2)));
}
