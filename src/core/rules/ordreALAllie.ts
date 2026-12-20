/**
 * V4-197 (Instruction, Manœuvre tactique ; esquisse A du 20 décembre) — un
 * ordre donné à un allié : il reçoit sa propre offre de réaction. Une
 * activation `ally_offer` vise deux créatures, l'allié (du camp de celui qui
 * ordonne) et l'ennemi (l'autre camp) :
 *
 * - `attack` : l'allié attaque l'ennemi avec sa Réaction (son arme, ou son bloc
 *   pour un PNJ), le dé de l'ordre en plus aux dégâts s'il touche ;
 * - `half_move` : l'allié se déplace de la moitié de sa Vitesse, sans attaque
 *   d'Opportunité de l'ennemi (la carte de la danse, à la table).
 *
 * À la table, l'offre se pose sous la ligne de l'allié (`reaction:<règle>:<ennemi>`) :
 * sa joueuse répond, le MJ pour un PNJ allié. En solo, un compagnon répond d'office.
 * Les règles de ces offres sont des clés du moteur, sans « : » : `ordre-de-frapper-d<faces>`
 * et `ordre-de-deplacement`.
 */
export const ORDRE_DE_FRAPPER = "ordre-de-frapper";
export const ORDRE_DE_DEPLACEMENT = "ordre-de-deplacement";

export function regleDeLOrdre(offre: { kind: "attack"; faces: number } | { kind: "half_move" }): string {
  return offre.kind === "attack" ? `${ORDRE_DE_FRAPPER}-d${Math.max(1, Math.round(offre.faces))}` : ORDRE_DE_DEPLACEMENT;
}

/** Les faces du dé d'un ordre de frapper ; `null` : une autre règle. */
export function deDeLOrdre(regle: string): number | null {
  const m = new RegExp(`^${ORDRE_DE_FRAPPER}-d(\\d{1,2})$`).exec(regle);
  return m ? Number(m[1]) : null;
}

export const estUnOrdreDeDeplacement = (regle: string): boolean => regle === ORDRE_DE_DEPLACEMENT;

/** L'allié et l'ennemi parmi les cibles : l'allié du camp de celui qui ordonne (lui exclu), l'ennemi de l'autre. */
export function allieEtEnnemi<T extends { id: string; allie: boolean }>(cibles: readonly T[], p: { camp: boolean; auteur: string | null }): { allie: T; ennemi: T } | null {
  const allie = cibles.find((c) => c.allie === p.camp && c.id !== p.auteur);
  const ennemi = cibles.find((c) => c.allie !== p.camp);
  return allie && ennemi ? { allie, ennemi } : null;
}

/** Les alliés qu'une suite peut viser (`follow_up_other.allies`) : le camp de l'auteur, debout, lui exclu. */
export function alliesDuCoup<T extends { id: string; nom: string; allie: boolean; pv: number | null }>(lignes: readonly T[], p: { auteur: string | null; camp: boolean }): { id: string; nom: string }[] {
  return lignes.filter((l) => l.allie === p.camp && l.id !== p.auteur && (l.pv ?? 1) > 0).map((l) => ({ id: l.id, nom: l.nom }));
}
