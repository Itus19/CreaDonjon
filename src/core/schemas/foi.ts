import { z } from "zod";
import { zFaitsDeFoi } from "../worldgen/doctrineFaits";

/**
 * V5-34 — ce que l'état de jeu garde de la foi d'une entité : la foi où ces
 * points furent gagnés, de quoi en relire la doctrine (les faits de V4-384 et
 * ses écarts, relevés au dernier rite), la Faveur qui reste, et de quand date
 * chaque acte. Ni la Ferveur ni ce que la foi pense d'un acte n'y sont : ils se
 * relisent (règle 16). Rien n'y est secret : c'est sa propre foi.
 */
export const zFoiGardee = z.object({
  of: z.string().min(1).max(300),
  creed: z.object({ facts: zFaitsDeFoi, ways: z.array(z.string().max(60)).max(40) }),
  points: z.number().int().min(0).max(1_000),
  /** La journée où chaque acte a compté pour la dernière fois. */
  acts: z.record(z.string().max(40), z.string().max(60)),
  /** L'année du dernier pèlerinage, par lieu. */
  pilgrimages: z.record(z.string().max(200), z.number().int()),
});
export type FoiGardee = z.infer<typeof zFoiGardee>;
