/**
 * V4-100 — ce qu'une bête hors du commun laisse à qui la dépèce : une peau, un
 * os, un organe. À part du catalogue : le sac le lit jusque dans le navigateur.
 */
export const GENRES_DE_RESTES = ["hide", "bone", "organ"] as const;
export type GenreDeRestes = (typeof GENRES_DE_RESTES)[number];

/** V4-101 — les os de pierre : leur taille fait leur poids et leur prix. */
export const TAILLES_DE_FOSSILE = ["small", "large", "giant"] as const;
export type TailleDeFossile = (typeof TAILLES_DE_FOSSILE)[number];
/** Où la pierre s'ouvre : une falaise, une carrière, un désert raviné, une berge. */
export const LIEUX_DE_FOSSILES = ["cliff", "quarry", "badlands", "riverbank"] as const;
export type LieuDeFossiles = (typeof LIEUX_DE_FOSSILES)[number];
