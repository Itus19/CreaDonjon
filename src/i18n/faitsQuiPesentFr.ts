/**
 * V4-220 — Détruire des vivres, tel qu'une phrase l'annonce. Des données, lues
 * par `src/core/rules/faitsDuTour.ts`. Sans accents ; la première personne du
 * présent et l'infinitif.
 */
export const DETRUIRE_FR = {
  present: ["brule", "incendie", "embrase", "enflamme", "detruis", "saccage", "devaste", "mets le feu a", "mets le feu au", "mets le feu aux", "boute le feu a", "boute le feu au", "boute le feu aux", "fous le feu a", "fous le feu au", "fous le feu aux", "reduis en cendres"],
  infinitif: ["bruler", "incendier", "embraser", "enflammer", "detruire", "saccager", "devaster", "mettre le feu a", "mettre le feu au", "mettre le feu aux", "bouter le feu a", "bouter le feu au", "bouter le feu aux", "foutre le feu a", "foutre le feu au", "foutre le feu aux", "reduire en cendres"],
} as const;

/** Ce qui tient les vivres d'une ville. `tout` : la phrase les vise tous à la fois. */
export const RESERVES_FR = {
  un: ["grenier", "grenier a ble", "grenier a grain", "silo", "grange", "entrepot a grain", "entrepot de grain", "entrepot de vivres", "reserve de grain", "reserve de vivres", "magasin a ble", "champ de ble", "moisson", "recolte"],
  tout: ["greniers", "silos", "granges", "entrepots a grain", "entrepots de grain", "entrepots de vivres", "reserves", "reserves de grain", "reserves de vivres", "champs", "champs de ble", "moissons", "recoltes"],
} as const;

/** Ce que le moteur dit au récit quand des réserves brûlent. */
export function phraseDesReserves(part: number): string {
  const combien = part >= 0.9 ? "presque toutes les réserves" : part >= 0.45 ? "près de la moitié des réserves" : part >= 0.2 ? "une bonne part des réserves" : part >= 0.05 ? "une petite part des réserves" : "à peine de quoi se remarquer";
  return `Le feu prend et le grain est perdu : c'est ${combien} de la ville. Les gens s'en apercevront si la récolte est mauvaise.`;
}
