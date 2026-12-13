/**
 * V4-172 — ce qu'une attaque du moine porte de la phrase du solo jusqu'à ses
 * dégâts (`PendingRequest`) : la frappe d'action Bonus (Arts martiaux) ou du
 * Déluge de coups, et les techniques jouées à la touche (Frappe
 * étourdissante, Technique de la Paume, Paume vibratoire). Les noms vivent
 * ici, hors de `rules/moine.ts`, pour que le schéma de l'état d'exécution
 * n'importe pas le noyau des règles.
 */
export const FRAPPES_DU_MOINE = ["bonus", "flurry"] as const;
export type FrappeDuMoine = (typeof FRAPPES_DU_MOINE)[number];

export const TECHNIQUES_DU_MOINE = ["stunning", "addle", "push", "topple", "quivering"] as const;
export type TechniqueDuMoine = (typeof TECHNIQUES_DU_MOINE)[number];
