import { z } from "zod";

/**
 * V5-78 — bloc « Carte d'avant », posé sur la frise du monde quand le MJ
 * réimporte une carte corrigée : de quoi annuler la dernière correction, et
 * elle seule. `gz` : la carte d'avant en JSON, compressée (gzip, base64),
 * relue par `zCarteDAvant`. Toujours réservé au MJ.
 */
export const zMapBackupBlockData = z.object({
  __v: z.literal(1),
  gz: z.string().max(3_000_000).nullable(),
  /** L'année de la correction, telle que l'écran la dit. */
  annee: z.number().int().optional(),
});
export type MapBackupBlockData = z.infer<typeof zMapBackupBlockData>;
export const DEFAULT_MAP_BACKUP_BLOCK_DATA: MapBackupBlockData = { __v: 1, gz: null };
