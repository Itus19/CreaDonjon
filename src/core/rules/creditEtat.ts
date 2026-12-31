import { z } from "zod";
import { zInventoryItem } from "../schemas/blocks/inventory";
import { CREANCIERS, SURETES } from "../worldgen/credit";

/**
 * V4-335 (`specs/societes.md` §5.8) — les prêts du personnage : ce qu'il doit et
 * ce qu'on lui doit. Gardés dans la scène (champ facultatif, aucune migration),
 * donc défaits par « Annuler ce tour ». Les prêts des PNJ, eux, se déduisent.
 * Module PUR, à part de `credit.ts` : la scène part au navigateur.
 */
const zId = z.string().min(1).max(200);
const zNom = z.string().min(1).max(200);
const zJour = z.number().int().min(0);

export const zPret = z.object({
  /** `true` : le personnage doit ; `false` : on lui doit. */
  du: z.boolean(),
  creancier: z.enum(CREANCIERS),
  /** L'autre personne, quand elle a une page ou un nom. */
  avec: z.object({ id: zId.optional(), nom: zNom }).optional(),
  proche: z.literal(true).optional(),
  cache: z.literal(true).optional(),
  cityId: zId,
  principalCp: z.number().int().min(1),
  /** Ce qui sera dû au terme, intérêt compris ; baisse quand on rend. */
  resteCp: z.number().int().min(1),
  surete: z.enum(SURETES),
  /** Le gage remis : la ligne du sac, rendue telle quelle. */
  gage: z.object({ ligne: zInventoryItem, nom: zNom }).optional(),
  caution: z.object({ id: zId, nom: zNom }).optional(),
  terme: zJour,
  /** On l'a prévenu que le terme approche. */
  prevenu: z.literal(true).optional(),
  /** Le terme est passé et rien n'a suffi : on le cherche dans cette ville. */
  enFuite: z.literal(true).optional(),
});
export type Pret = z.infer<typeof zPret>;

export const PRETS_MAX = 12;
export const zCredit = z.object({
  jour: zJour,
  prets: z.array(zPret).max(PRETS_MAX),
  /** Il travaille pour qui il n'a pas pu payer, là où la loi l'admet. */
  servitude: z.object({ cityId: zId, jours: z.number().int().min(1), absent: z.number().int().min(0) }).optional(),
  /** Les villes où l'on sait qu'il ne rend pas : personne ne lui prête plus. */
  marques: z.array(zId).max(20),
});
export type Credit = z.infer<typeof zCredit>;
