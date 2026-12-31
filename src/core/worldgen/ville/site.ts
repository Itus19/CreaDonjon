import { z } from "zod";

/**
 * V5-13 (specs/generation-du-monde.md §12.4) — le site d'une ville : de quel
 * côté est la mer, par où entre et sort le fleuve, dans quelles directions
 * partent les liens. Lu une fois sur la carte, à l'import, et gardé au bloc
 * `settlement` comme le climat et les traits de la ville : c'est ce que la
 * carte de CE monde dit du lieu. Une ville qui n'en a pas (un vieux monde, une
 * ville écrite à la main) garde le plan d'avant, au bâtiment près.
 *
 * Une direction est en degrés entiers : 0 au nord, 90 à l'est, comme les vents.
 */

const zDirection = z.number().int().min(0).max(359);

export const VOIES_DU_SITE_MAX = 8;

export const zSiteDeVille = z.object({
  /** De quel côté est l'eau : la mer, ou un lac. Absent : la ville n'est pas sur la côte. */
  sea: zDirection.optional(),
  /** Le côté d'où vient le fleuve, celui où il va, et sa largeur en mètres. */
  river: z.object({ from: zDirection, to: zDirection, width: z.number().min(2).max(80) }).optional(),
  /** Où partent les liens de terre, la route avant le sentier. */
  roads: z.array(zDirection).max(VOIES_DU_SITE_MAX),
});
export type SiteDeVille = z.infer<typeof zSiteDeVille>;

/** Le vecteur unité d'une direction, sur un plan dont l'axe y va vers le bas. */
export function vecteurDe(direction: number): { x: number; y: number } {
  const a = (direction * Math.PI) / 180;
  return { x: Math.sin(a), y: -Math.cos(a) };
}

export function directionDe(dx: number, dy: number): number {
  return (Math.round((Math.atan2(dx, -dy) * 180) / Math.PI) + 360) % 360;
}

/** L'écart entre deux directions, de 0 à 180. */
export function ecartDeDirection(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}
