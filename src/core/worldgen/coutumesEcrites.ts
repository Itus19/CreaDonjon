import { z } from "zod";
import { CLES_DE_PRATIQUES, CRANS, type Pratique } from "./coutumes";
import { GESTES_DE_FETE } from "./culture/gestesDeFete";
import { PORTRAITS } from "./nomsDesPortraits";

/**
 * V4-271 (`specs/societes.md` §1.14) — les coutumes que le MJ écrit dans le bloc
 * « Ville » : le cran d'une pratique, des fêtes, un portrait. Ce qui est écrit
 * l'emporte sur ce qui se calcule, partout. Module PUR.
 */
export const FETES_ECRITES_MAX = 12;
export const zFeteEcrite = z.object({
  nom: z.string().trim().min(1).max(80),
  mois: z.number().int().min(1).max(40),
  jour: z.number().int().min(1).max(100),
  duree: z.number().int().min(1).max(30).default(1),
  gestes: z.array(z.enum(GESTES_DE_FETE)).max(GESTES_DE_FETE.length).default([]),
});
export type FeteEcrite = z.infer<typeof zFeteEcrite>;

export const zCoutumesEcrites = z.object({
  crans: z.partialRecord(z.enum(CLES_DE_PRATIQUES as [Pratique, ...Pratique[]]), z.enum(CRANS)).optional(),
  fetes: z.array(zFeteEcrite).max(FETES_ECRITES_MAX).optional(),
  /** « Aucun » se dit `none` : la ville ne porte aucun portrait, même déduit. */
  portrait: z.enum([...PORTRAITS, "none"]).optional(),
});
export type CoutumesEcrites = z.infer<typeof zCoutumesEcrites>;
