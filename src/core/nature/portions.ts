import type { ReserveFamily } from "./familles";

/** À part de `recolte.ts` : l'écran du solo compte des portions sans charger le catalogue de la nature. */

/** Ce que pèse une portion : un repas, une poignée d'herbes, un fagot. */
export const PORTION_KG: Record<ReserveFamily, number> = { small_game: 0.25, big_game: 0.25, predators: 0.25, fish: 0.25, fruits: 0.25, roots: 0.25, mushrooms: 0.25, herbs: 0.05, wood: 2 };
export const portionEnKg = (f: ReserveFamily): number => PORTION_KG[f];
const LIVRES_PAR_KG = 2.2046;
export const portionEnLivres = (f: ReserveFamily): number => Math.round(PORTION_KG[f] * LIVRES_PAR_KG * 100) / 100;
