import { z } from "zod";
import { GENRES_DE_PUISSANCE } from "../worldgen/puissances";

/**
 * V5-35 — ce que l'état de jeu garde du pacte d'une entité : avec qui, les
 * points qu'on lui a prêtés, ce qu'elle doit et pour quand. Ni le niveau du
 * lien ni les sorts prêtés n'y sont : ils se relisent (règle 16).
 */
export const zPacteGarde = z.object({
  power: z.object({
    kind: z.enum(GENRES_DE_PUISSANCE),
    name: z.string().min(1).max(120),
    /** Le fait de l'histoire (`power_rise:…`) ; `table:…` pour une puissance nommée par le MJ. */
    source: z.string().min(1).max(200),
  }),
  points: z.number().int().min(0).max(1_000),
  /** Ce qu'elle doit ; `null` : elle est quitte. */
  debt: z
    .object({
      /** De 1 (un message à porter) à 5. */
      weight: z.number().int().min(1).max(5),
      /** Le jour de l'horloge où la puissance la réclame ; `null` : à la table, le MJ choisit. */
      due: z.number().int().nullable(),
      /** Réclamée : la graine de l'intrigue qui la porte. */
      seed: z.number().int().min(0).optional(),
      /** La quête qui dit le service. */
      quest: z.string().max(120).optional(),
    })
    .nullable(),
  /** Les services rendus. */
  served: z.number().int().min(0).max(10_000),
  /** Rompu : par son refus, ou parce que la puissance n'est plus. */
  ended: z.enum(["refused", "gone"]).optional(),
  /** Les puissances qu'elle a trahies : elles ne signent plus. */
  betrayed: z.array(z.string().max(200)).max(20),
});
export type PacteGarde = z.infer<typeof zPacteGarde>;
export type DetteDePacte = NonNullable<PacteGarde["debt"]>;
