/** Qui a élevé : la liste est fermée, chacune change une chose (§5.2). */
export const FOYERS = ["two_parents", "one_parent", "grandparents", "kin", "adoptive", "master", "institution", "none"] as const;
export type Foyer = (typeof FOYERS)[number];
