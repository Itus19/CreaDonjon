import { z } from "zod";
import { zParler } from "../worldgen/parlers";

/**
 * V4-375 — les langues d'un personnage, dans la scène. À part de la règle
 * (`langues.ts`) : `scene.ts` ne lit que ce fichier. Module PUR.
 */

export const SORTS_DES_LANGUES = ["understands", "speaks"] as const;

export const zLanguesDuPersonnage = z.object({
  /** Celle de son peuple. */
  origine: zParler,
  /** La langue de commerce de sa région de départ. */
  commerce: zParler.optional(),
  /** Celles qu'il a dites connaître, une par langue de règles libre de sa fiche. */
  choisies: z.array(zParler).max(20),
  /** Les langues de règles de sa fiche, hors le commun. */
  regles: z.array(z.string().min(1).max(60)).max(20),
  /** Un sort qui fait tout comprendre, ou tout comprendre et parler. */
  sort: z.enum(SORTS_DES_LANGUES).optional(),
  /** L'interprète loué : où, et le dernier jour payé. */
  interprete: z.object({ cityId: z.string().min(1).max(200), jusqua: z.number().int().min(0) }).optional(),
  /** Les villes dont on lui a dit la langue. */
  dites: z.array(z.string().min(1).max(200)).max(80),
});
export type LanguesDuPersonnage = z.infer<typeof zLanguesDuPersonnage>;
