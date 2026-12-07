import { z } from "zod";

/**
 * V3.2-201 — la dernière visite d'une ville par le personnage, gardée dans la
 * scène (`scene.visitesDesVilles`, par identifiant de site) : ce qu'il a vu
 * en partant, que la visite suivante compare (`visite.ts`). Module léger, sans
 * la simulation, pour que `scene.ts` le lise.
 */

/** Les villes dont la scène garde la dernière visite (les plus récentes). */
export const VISITES_GARDEES = 40;

export const zVisiteDeVille = z.object({
  /** La saison absolue de la visite (`année × 4 + saison`). */
  quand: z.number().int(),
  population: z.number().min(0),
  maitre: z.string().min(1).max(80).nullable(),
  famine: z.boolean(),
  malade: z.boolean(),
  murailles: z.boolean(),
  /** Les fléaux de la mémoire de la ville déjà vus, `année|genre`. */
  fleaux: z.array(z.string().min(1).max(40)).max(16),
});
export type VisiteDeVille = z.infer<typeof zVisiteDeVille>;
