/**
 * V5-41 (`specs/poignees-du-temps-et-de-la-matiere.md` §2.1) — une créature
 * sortie du temps : une marque de ligne, posée et levée avec le sort qui la
 * tient. Rien ne la blesse, rien ne la pousse, elle ne vieillit pas. Module PUR.
 */
export const MARQUE_HORS_DU_TEMPS = "hors_du_temps";
export const horsDuTemps = (conditions: readonly string[]): boolean => conditions.includes(MARQUE_HORS_DU_TEMPS);
