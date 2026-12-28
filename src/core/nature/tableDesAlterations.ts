import { z } from "zod";
import donnee from "@/data/nature/alterations.json";
import { CLES_D_ALTERATION, type CleDAlteration } from "./clesDAlteration";
import { TEINTES } from "./teintes";

/**
 * V4-99 — la table des altérations, à part des tirages (`alterations.ts`) :
 * les denrées altérées de l'histoire (V4-103) la lisent sans charger la
 * récolte ni la scène.
 */
const zAlteration = z.object({
  key: z.enum(CLES_D_ALTERATION),
  /** Le nom que la propriété donne à la plante ; `null` : elle garde le sien (« pied altéré »). */
  name: z.string().min(1).nullable(),
  tints: z.array(z.enum(TEINTES)),
  sign: z.string().min(1),
});
export type Alteration = z.infer<typeof zAlteration>;
export const ALTERATIONS: readonly Alteration[] = z.array(zAlteration).parse(donnee);

export function alteration(cle: CleDAlteration): Alteration {
  return ALTERATIONS.find((a) => a.key === cle)!;
}
