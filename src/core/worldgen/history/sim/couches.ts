import { SeededRng } from "../../../dice/rng";
import { deriveSeed } from "../../seed";

/**
 * V3.2-186 (ADR 0137) — Les couches du pas annuel, dans l'ordre où elles
 * passent chaque année (specs/histoire-du-monde.md §5). Les couches à venir
 * (climat, récoltes, catastrophes, population, économie, politique)
 * s'inséreront à leur place dans cette liste.
 */
export const COUCHES = ["fondations", "regnes", "guerres"] as const;
export type Couche = (typeof COUCHES)[number];

/**
 * Le générateur d'une couche pour une année : une graine par couche et par
 * année. Retirer ou ajouter une couche ne décale aucun tirage des autres
 * (spec §3, principe 4).
 */
export function rngOf(worldSeed: number, couche: Couche, year: number | "plan"): SeededRng {
  return new SeededRng(deriveSeed(worldSeed, `history:${couche}`, year));
}
