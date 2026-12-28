/**
 * V4-99 — les altérations possibles d'une plante, liste fermée, à part de la
 * donnée : le sac et les blocs du wiki les lisent sans charger le catalogue.
 * `better_*` : l'usage de base en mieux ; `spoiled` : la plante gâtée ; les
 * douze autres sont la table des propriétés de `docs/nature/flore.md`.
 */
export const CLES_D_ALTERATION = [
  "better_edible", "better_medicinal", "better_toxic", "better_timber", "better_fiber", "better_dye", "better_aromatic", "better_fodder", "spoiled",
  "moon_tear", "bloodleaf", "frostbloom", "emberwort", "nightlight", "drowsehollow", "liars_herb", "echo_root", "hushleaf", "breathweed", "iron_thorn", "mother_vine",
] as const;
export type CleDAlteration = (typeof CLES_D_ALTERATION)[number];

/** Celles qui servent telles quelles, sans être préparées ni vendues ; un test les tient d'accord avec leurs règles (`reglesDesPlantes.ts`). */
const TELLES_QUELLES: ReadonlySet<CleDAlteration> = new Set(["better_edible", "moon_tear", "bloodleaf", "frostbloom", "emberwort", "nightlight", "liars_herb", "echo_root", "hushleaf", "breathweed", "mother_vine"]);
export const sertTelleQuelle = (cle: CleDAlteration): boolean => TELLES_QUELLES.has(cle);
