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

/** V4-99 — un pied altéré par la magie a été pris là, ce jour-là : la contrée met des années à en redonner un. Ni l'espèce ni la propriété n'y sont. */
export const zPiedPris = z.object({ contree: z.string().min(1).max(80), jour: z.number().int() });
export type PiedPris = z.infer<typeof zPiedPris>;
export const PIEDS_SUIVIS_MAX = 60;

/** V4-101 — un pays dont le personnage sait que des os de pierre y affleurent, et combien il en a sorti. Ni l'espèce ni ce qui reste n'y sont. */
export const zFossilesConnus = z.object({ contree: z.string().min(1).max(80), pris: z.number().int().min(0).max(20) });
export type FossilesConnus = z.infer<typeof zFossilesConnus>;
export const FOSSILES_SUIVIS_MAX = 40;

/** V4-78 — qui, dans la scène, est une bête de la contrée : son espèce du catalogue, et où sa mort se comptera. */
export const zBetesDeLaScene = z.object({
  contree: z.string().min(1).max(200),
  joursParAn: z.number().positive(),
  creatures: z.array(z.object({ entityId: z.string().min(1).max(64), espece: z.string().min(1).max(80) })).min(1).max(16),
});
export type BetesDeLaScene = z.infer<typeof zBetesDeLaScene>;

/** V4-78 — une bête abattue, là où elle est tombée. `kg` : la viande encore dessus ; `peau` : pas encore prise. */
export const zCarcasse = z.object({
  espece: z.string().min(1).max(80),
  locationId: z.string().min(1).max(64),
  jour: z.number().int().nonnegative(),
  kg: z.number().min(0),
  peau: z.boolean(),
  /** V4-100 : une bête altérée ; ce que cherchent les connaisseurs est encore dessus. */
  restes: z.literal(true).optional(),
});
export type Carcasse = z.infer<typeof zCarcasse>;
export const CARCASSES_MAX = 12;
