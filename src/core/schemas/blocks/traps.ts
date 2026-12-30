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
 *
 * `plan` (esquisse C, choisie par l'auteur le 17 décembre 2026) : le piège
 * posé sur le plan d'un combat, ses cases de 1,50 m (la grille de V4-155).
 * Facultatif et sans changer `__v`. Les cases d'un piège repéré se recopient
 * dans `combats.obstacles` (sorte `trap`) : c'est ce que voit la table.
 */
export const MAX_CASES_DE_PIEGE = 60;
export const zCaseDePiege = z.object({ c: z.number().int().min(-700).max(700), r: z.number().int().min(-700).max(700) }).strict();
export type CaseDePiege = z.infer<typeof zCaseDePiege>;
export const zPiegeSurLePlan = z
  .object({ combatId: z.string().uuid(), cases: z.array(zCaseDePiege).max(MAX_CASES_DE_PIEGE) })
  .strict()
  .refine((p) => new Set(p.cases.map((x) => `${x.c}:${x.r}`)).size === p.cases.length, { message: "Une case en double." });
export type PiegeSurLePlan = z.infer<typeof zPiegeSurLePlan>;

export const zTrapInstance = z.object({
  id: z.string().regex(/^[A-Za-z0-9_-]{1,40}$/),
  cle: z.string().regex(/^[a-z0-9-]{1,40}$/),
  palier: z.number().int().min(1).max(20),
  piece: z.string().min(1).max(80).nullable(),
  objet: z.string().trim().min(1).max(60).nullable(),
  etat: z.enum(["arme", "neutralise", "inerte"]),
  declenchements: z.number().int().min(0).max(999),
  plan: zPiegeSurLePlan.optional(),
  /** Un piège qui continue après s'être déclenché (la pierre qui roule) : `true` quand il s'est arrêté (contre un mur, ou freiné). Facultatif. */
  arrete: z.boolean().optional(),
  /** V4-118 (H13) : ce que ses tables sans remise ont déjà tiré (clé `table:<nom>`, un bit par entrée). Facultatif. */
  tirages: z.record(z.string().regex(/^table:/), z.number().int().nonnegative()).optional(),
  /**
   * V4-195 (Glyphe de garde) : posé par un sort, ses chiffres viennent du lanceur et non de la fiche : le DD de ses
   * sorts (détection et sauvegarde), le type de dégâts choisi et le nombre de d8 selon l'emplacement. Facultatif.
   */
  sort: z
    .object({
      dd: z.number().int().min(1).max(40),
      type: z.string().regex(/^[a-z]{1,20}$/),
      des: z.number().int().min(1).max(20),
      /** V4-195 (Glyphe à sort) : le sort rangé, joué sur qui déclenche avec le bonus d'attaque et le niveau du lanceur. */
      range: z.object({ cle: z.string().regex(/^[a-z0-9-]{1,60}$/), nom: z.string().min(1).max(80), niveau: z.number().int().min(1).max(9), attaque: z.number().int().min(-10).max(30) }).strict().optional(),
    })
    .strict()
    .optional(),
});
export type TrapInstance = z.infer<typeof zTrapInstance>;

export const zTrapsBlockData = z.object({
  __v: z.literal(1),
  traps: z.array(zTrapInstance).max(40),
});
export type TrapsBlockData = z.infer<typeof zTrapsBlockData>;

export const DEFAULT_TRAPS_BLOCK_DATA: TrapsBlockData = { __v: 1, traps: [] };
