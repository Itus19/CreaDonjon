import { z } from "zod";

/**
 * V4-96 — le bloc « Pièges » d'un lieu : les pièges posés là, chacun d'après
 * une fiche du SRD (`data/srd/pieges-2024.json`, `cle`) à une tranche de
 * niveaux (`palier` : le premier niveau de la tranche). Un piège est un
 * secret du MJ : le bloc est toujours réservé au MJ (`GM_ONLY_BLOCK_TYPES`,
 * RLS sur `visibility_level`) ; ce que la personne qui joue en sait se lit
 * dans ses facettes découvertes (`trap:<id>--<détection>`), jamais dans ce bloc.
 *
 * `piece` : le nom d'une pièce du lieu (bloc « Pièces », la pièce de la scène
 * solo : `pieceCourante`), comparé sans accents ni casse ; `null` : l'espace
 * principal du lieu. `objet` : sur quoi est le piège quand ce n'est pas le
 * sol (« coffre », « porte »), en mots que la phrase du joueur nomme.
 * `etat` : `arme`, `neutralise` (désarmé, calé), `inerte` (il a joué et ne se
 * réarme plus). `declenchements` : combien de fois il a joué.
 */
export const zTrapInstance = z.object({
  id: z.string().regex(/^[A-Za-z0-9_-]{1,40}$/),
  cle: z.string().regex(/^[a-z0-9-]{1,40}$/),
  palier: z.number().int().min(1).max(20),
  piece: z.string().min(1).max(80).nullable(),
  objet: z.string().trim().min(1).max(60).nullable(),
  etat: z.enum(["arme", "neutralise", "inerte"]),
  declenchements: z.number().int().min(0).max(999),
});
export type TrapInstance = z.infer<typeof zTrapInstance>;

export const zTrapsBlockData = z.object({
  __v: z.literal(1),
  traps: z.array(zTrapInstance).max(40),
});
export type TrapsBlockData = z.infer<typeof zTrapsBlockData>;

export const DEFAULT_TRAPS_BLOCK_DATA: TrapsBlockData = { __v: 1, traps: [] };
