import { z } from "zod";

/**
 * V5-20 (ADR 0223) — la pratique d'une entité sans classe : ses heures par
 * compétence, jamais son niveau (règle 16) ; `day`, les heures déjà comptées
 * dans la journée en cours. Gardée dans l'état de jeu d'un personnage, et dans
 * la fiche d'un PNJ (V5-47, ADR 0226).
 */
const zHeures = z.record(z.string().min(1).max(240), z.number().finite().positive().max(1e15));
export const zPratiqueGardee = z.object({
  hours: zHeures,
  day: z.object({ key: z.string().min(1).max(60), hours: z.number().min(0).max(24) }).optional(),
  /** V5-32 : les mélanges d'éléments déjà essayés, réussis ou non : l'atelier ne les cache plus. */
  mixes: z.array(z.string().min(1).max(60)).max(200).optional(),
  /** V4-412 : les enchantements dont on sait la recette, par clé du fonds de propriétés : ils se posent sans jet. */
  enchants: z.array(z.string().min(1).max(60)).max(200).optional(),
  /** V5-28 : l'âge et le jour où ses années ont été comptées pour la dernière fois ; `hours`, ses heures ce jour-là (tare qui rouille). */
  aged: z.object({ age: z.number().int().min(0).max(100_000), day: z.number().finite(), hours: zHeures.optional() }).optional(),
});
export type PratiqueGardee = z.infer<typeof zPratiqueGardee>;
