/**
 * V4-346 — les sept voix d'une ville (`voix.ts`), seules dans leur fichier : la
 * scène les écrit (`nouvelles.ts`, `tamisDuPresent.ts`) sans rien importer d'autre.
 */

/** L'ordre est celui des données : on ajoute à la fin, on ne retire jamais. */
export const VOIX = ["crier", "sermon", "market", "pedlars", "letters", "placards", "stage"] as const;
export type Voix = (typeof VOIX)[number];
