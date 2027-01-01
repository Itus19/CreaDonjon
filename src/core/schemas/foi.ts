import { z } from "zod";
import { DOMAINES } from "../worldgen/doctrineFaits";

/**
 * V5-34 — ce que l'état de jeu garde de la foi d'une entité : la foi où ces
 * points furent gagnés, les domaines de ses dieux (ils ne changent jamais), la
 * Faveur qui reste, et de quand date chaque acte. Le niveau de Ferveur se
 * relit des heures de pratique (règle 16).
 */
export const zFoiGardee = z.object({
  of: z.string().min(1).max(300),
  domains: z.array(z.enum(DOMAINES)).max(6),
  points: z.number().int().min(0).max(1_000),
  /** La journée où chaque acte a compté pour la dernière fois. */
  acts: z.record(z.string().max(40), z.string().max(60)),
  /** L'année du dernier pèlerinage, par lieu. */
  pilgrimages: z.record(z.string().max(200), z.number().int()),
});
export type FoiGardee = z.infer<typeof zFoiGardee>;
