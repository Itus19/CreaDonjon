import { z } from "zod";
import { SECTEURS } from "../worldgen/travail";

/**
 * V4-334 (`specs/societes.md` §5.11) — ce que la scène garde du travail d'un
 * personnage : son emploi du moment, les métiers où on l'a reçu, les communes
 * qui l'ont accueilli. À part de la règle (`metier.ts`) : l'état d'une scène se
 * lit aussi dans le navigateur. Module PUR.
 */

const zId = z.string().min(1).max(200);
const zJour = z.number().int().min(0);
const zCp = z.number().int().min(0);

/** À gages chez quelqu'un ; à son compte ; à son compte sans en avoir le droit ; à la pièce ; les journées dues à la commune, contre sa part. */
export const GENRES_D_EMPLOI = ["hired", "own", "unlicensed", "piece", "commons"] as const;
export type GenreDEmploi = (typeof GENRES_D_EMPLOI)[number];

export const zEmploi = z.object({
  genre: z.enum(GENRES_D_EMPLOI),
  cityId: zId,
  secteur: z.enum(SECTEURS),
  gageCp: zCp,
  /** Journées faites ; `jours` : combien l'ouvrage à la pièce en demande. */
  faits: z.number().int().min(0),
  jours: z.number().int().min(1).max(60).optional(),
  /** Journées de suite sans paraître. */
  absent: z.number().int().min(0).max(1_000),
});
export type Emploi = z.infer<typeof zEmploi>;

export const zMetier = z.object({
  jour: zJour,
  /** Les nuits passées de suite dans une même ville : ce qu'une commune regarde avant d'accueillir. */
  sejour: z.object({ cityId: zId, nuits: z.number().int().min(0) }).optional(),
  emploi: zEmploi.optional(),
  /** Là où une guilde l'a reçu, ou un permis lui a été donné. */
  recu: z.array(z.object({ cityId: zId, secteur: z.enum(SECTEURS) })).max(40),
  communes: z.array(zId).max(20),
  /** Le dernier jour où il a montré un ouvrage, et celui de son dernier secours. */
  essai: zJour.optional(),
  secours: zJour.optional(),
});
export type Metier = z.infer<typeof zMetier>;
