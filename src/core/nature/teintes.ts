/**
 * V4-98 — les mots de l'empreinte magique (specs/faune-et-flore.md §3.8), à
 * part du calcul (`empreinte.ts`) : les blocs du wiki les lisent, et le
 * navigateur n'a pas à charger la carte du monde avec eux.
 */
export const TEINTES = ["fire", "cold", "storm", "life", "death", "mind", "shadow", "light"] as const;
export type Teinte = (typeof TEINTES)[number];
export type NiveauDEmpreinte = "none" | "faint" | "marked" | "strong";

/** Ce qui marque une terre. Tout vient de l'histoire simulée, sauf les sources (V4-51, V4-42). */
export const ORIGINES_D_EMPREINTE = ["source", "artefact", "mage_war", "magic_disaster", "power", "marked_place"] as const;
export type OrigineDEmpreinte = (typeof ORIGINES_D_EMPREINTE)[number];
