import { z } from "zod";

/**
 * V4-86 — ce que la scène retient du commerce : des faits de jeu, jamais un
 * prix (règle 16). À part de `negoce.ts` parce que `scene.ts` le lit.
 */

/** Des ventes encore présentes à l'esprit des marchands d'une ville. */
export const zVentesRecentes = z.object({
  /** La ville de la carte, ou la page du lieu hors de la carte. */
  lieu: z.string().min(1).max(80),
  /** `gros:<denrée>` ou `famille:<famille>`. */
  cle: z.string().min(1).max(60),
  unites: z.number().int().positive(),
  /** Le jour où `unites` a été compté. */
  jour: z.number().int(),
});
export type VentesRecentes = z.infer<typeof zVentesRecentes>;

export const VENTES_SUIVIES_MAX = 60;

/** Le marchandage du jour dans un lieu : un seul essai, sa réussite comme son échec tiennent jusqu'au lendemain. */
export const zMarchandage = z.object({
  lieu: z.string().min(1).max(80),
  jour: z.number().int(),
  sens: z.enum(["achat", "vente"]),
  facteur: z.number().min(0.5).max(2),
});
export type Marchandage = z.infer<typeof zMarchandage>;
export type SensDuMarchandage = Marchandage["sens"];
