/** V4-76 (specs/faune-et-flore.md §3.7) — les plantes et les bêtes sous le nom de leur monde, ou sous leur vrai nom. À part : l'écran des réglages le lit sans charger le catalogue. */
export const NATURE_NAMES = ["world", "real"] as const;
export type NatureNames = (typeof NATURE_NAMES)[number];
