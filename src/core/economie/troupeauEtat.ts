import { z } from "zod";

/** V4-385 — ce que la partie garde d'un troupeau : des têtes, jamais des bêtes. À part de sa règle (`troupeau.ts`) : la scène part au navigateur. */

export const ESPECES_DE_TROUPEAU = ["cow", "ewe", "goat", "sow", "mare", "hen"] as const;
export type EspeceDeTroupeau = (typeof ESPECES_DE_TROUPEAU)[number];

export const TETES_MAX = 100_000;
export const zTroupeau = z.object({
  espece: z.enum(ESPECES_DE_TROUPEAU),
  /** Une bête du monde que la table ne connaît pas (clé du catalogue) : elle vit comme `espece`. */
  bete: z.string().min(1).max(64).optional(),
  adultes: z.number().int().min(0).max(TETES_MAX),
  /** Une ligne par portée ; `ne` : la saison (`année × 4 + saison`) où elle est née. */
  jeunes: z.array(z.object({ ne: z.number().int(), tetes: z.number().int().min(1).max(TETES_MAX) })).max(20),
});
export type Troupeau = z.infer<typeof zTroupeau>;
