import { z } from "zod";
import { RESERVE_FAMILIES } from "./familles";

/**
 * V4-75 — ce que la scène retient de la nature : ce qui a été prélevé, par
 * contrée et par famille, jamais un niveau (règle 16). À part de `reserve.ts`
 * parce que `scene.ts` le lit, et que l'écran lit `scene.ts` : le catalogue
 * entier ne doit pas partir avec.
 */

/** La pression la plus forte : elle vide une réserve foisonnante. */
export const PRESSION_MAX = 4;

export const zPrelevementGarde = z.object({
  /** Le site de la carte, ou la page du lieu hors de la carte. */
  contree: z.string().min(1).max(80),
  famille: z.enum(RESERVE_FAMILIES),
  /** La pression, en crans de réserve, au jour `jour` ; elle s'efface ensuite toute seule. */
  crans: z.number().positive().max(PRESSION_MAX),
  jour: z.number().int(),
});
export type PrelevementGarde = z.infer<typeof zPrelevementGarde>;

export const PRELEVEMENTS_SUIVIS_MAX = 120;
