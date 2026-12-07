import { SeededRng } from "../../../dice/rng";
import { deriveSeed } from "../../seed";

/**
 * V3.2-186 (ADR 0137) — Les couches du pas annuel, dans l'ordre où elles
 * passent chaque année (specs/histoire-du-monde.md §5). Les couches à venir
 * (climat, récoltes, catastrophes, population, économie, politique)
 * s'inséreront à leur place dans cette liste.
 */
export const COUCHES = ["climat", "recoltes", "fondations", "regnes", "guerres"] as const;
export type Couche = (typeof COUCHES)[number];

/**
 * Le générateur d'une couche pour une année : une graine par couche et par
 * année. Retirer ou ajouter une couche ne décale aucun tirage des autres
 * (spec §3, principe 4).
 */
/** Un tirage uniforme dans [0, 1). */
export function uniform(rng: SeededRng): number {
  return rng.nextInt(1_000_000) / 1_000_000;
}

/** Un tirage à peu près normal (moyenne 0, écart type 1) : somme de quatre uniformes, recentrée. */
export function gauss(rng: SeededRng): number {
  return (uniform(rng) + uniform(rng) + uniform(rng) + uniform(rng) - 2) * Math.sqrt(3);
}

export function rngOf(worldSeed: number, couche: Couche, year: number | "plan"): SeededRng {
  return new SeededRng(deriveSeed(worldSeed, `history:${couche}`, year));
}
