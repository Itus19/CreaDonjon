/** Les familles de réserve d'une contrée (`specs/faune-et-flore.md` §4.1). À part du catalogue : l'état de la scène les lit sans charger la donnée. */
export const RESERVE_FAMILIES = ["small_game", "big_game", "predators", "fish", "fruits", "roots", "mushrooms", "herbs", "wood"] as const;
export type ReserveFamily = (typeof RESERVE_FAMILIES)[number];
