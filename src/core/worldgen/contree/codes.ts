/**
 * V5-12 — les codes d'une case de la contrée, seuls : le navigateur les lit pour
 * dessiner, sans charger avec eux les bâtisseurs et le catalogue de la nature.
 */
export const EAU = { aucune: 0, riviere: 1, lac: 2, mer: 3, oasis: 4 } as const;
export const VOIE = { aucune: 0, route: 1, sentier: 2, chemin: 3 } as const;
export const OUVRAGE = { aucun: 0, pont: 1, gue: 2 } as const;
export const SOL = { hors: 0, eau: 1, champ: 2, pature: 3, verger: 4, bois: 5, lande: 6, marais: 7, roche: 8, sable: 9, neige: 10 } as const;
export const METIERS_DE_CAMPAGNE = ["labour", "elevage", "peche", "mine", "bois", "carriere"] as const;
