/**
 * V4-100 — ce qu'une bête hors du commun laisse à qui la dépèce : une peau, un
 * os, un organe. À part du catalogue : le sac le lit jusque dans le navigateur.
 */
export const GENRES_DE_RESTES = ["hide", "bone", "organ"] as const;
export type GenreDeRestes = (typeof GENRES_DE_RESTES)[number];
