import { z } from "zod";

/**
 * V4-401 (specs/butin-procedural.md §2, ADR 0218) — la recette d'un objet assemblé, gardée sur la ligne du sac. Rien de
 * dérivé n'y vit (règle 16) : la valeur, la capacité, la rareté et les modificateurs se recalculent d'après les tables.
 */
export const FACTURES = ["crude", "common", "careful", "fine", "master", "masterpiece"] as const;
export type Facture = (typeof FACTURES)[number];

const zCle = z.string().regex(/^[a-z][a-z0-9_]{0,59}$/);
const zReglages = z.record(zCle, z.union([z.number(), z.string().max(120)]));
/** V4-407 : combien de fois une propriété inconnue s'est montrée ; à la troisième, elle est reconnue. Ne part jamais au navigateur. */
const zVu = z.number().int().min(1).max(2).optional();

/** V4-411 : de deux à cinq pièces (un artefact de chaque genre). */
export const PANOPLIE_MIN = 2;
export const PANOPLIE_MAX = 5;
const zPieceDePanoplie = z.strictObject({
  id: z.string().min(1).max(160),
  name: z.string().min(1).max(200),
  /** Combien de pièces en tout, et laquelle est celle-ci. */
  size: z.number().int().min(PANOPLIE_MIN).max(PANOPLIE_MAX),
  piece: z.string().min(1).max(60),
  /** Ce pour quoi elle a été faite : dit le bonus d'ensemble (`data/butin/panoplies.json`). */
  purpose: zCle,
});
export type PieceDePanoplie = z.infer<typeof zPieceDePanoplie>;

/** V4-430 : l'état d'une pierre, de la moins chère à la plus belle. */
export const TAILLES_DE_GEMME = ["cracked", "rough", "cut", "fine", "perfect"] as const;
export type TailleDeGemme = (typeof TAILLES_DE_GEMME)[number];
/** V4-430 (spec §17) — une gemme, seule dans le sac ou sertie. Sa magie se voit dans la pierre : rien à y reconnaître. */
export const zGemme = z.strictObject({
  /** La sorte (`data/butin/gemmes.json`). */
  kind: zCle,
  cut: z.enum(TAILLES_DE_GEMME),
  prop: z.strictObject({ key: zCle, set: zReglages.optional() }).optional(),
});
export type Gemme = z.infer<typeof zGemme>;

export const zObjetFait = z.strictObject({
  /** La matière (`data/butin/matieres.json`) ; une clé inconnue se lit comme la matière courante de la base. */
  material: zCle,
  /** Un reste précis : `beast:<clé>`, ou l'id d'une créature nommée. */
  material_from: z.string().min(1).max(120).optional(),
  craft: z.enum(FACTURES),
  /** Les traits de facture ; un trait peut porter un repère (`ornate:<id de l'événement gravé>`). */
  traits: z.array(z.string().regex(/^[a-z][a-z0-9_]{0,59}(?::\S{1,120})?$/)).max(3).optional(),
  props: z.array(z.strictObject({ key: zCle, set: zReglages.optional(), known: z.literal(true).optional(), seen: zVu, awakened: z.literal(true).optional() })).max(8).optional(),
  flaws: z.array(z.strictObject({ key: zCle, set: zReglages.optional(), known: z.literal(true).optional(), seen: zVu })).max(4).optional(),
  /** La provenance : `town:<id>@<année>` ou `figure:<id>`. */
  origin: z.string().min(1).max(160).optional(),
  maker: z.string().min(1).max(160).optional(),
  seed: z.number().int(),
  name: z.string().min(1).max(200).optional(),
  /**
   * V4-407 : son inscription (nom, provenance, faits) a été lue. Absent en base : elle ne l'est pas. `false` n'existe que
   * dans ce qui part au navigateur : il y a une inscription, et on ne sait pas ce qu'elle dit.
   */
  read: z.boolean().optional(),
  /** V4-410 : ses hauts faits. `lived` : vécu par qui le porte, il se dit sans lire l'inscription. */
  deeds: z.array(z.strictObject({ year: z.number().int(), kind: zCle, ref: z.string().min(1).max(160).optional(), lived: z.literal(true).optional() })).max(12).optional(),
  /** V4-410 : son nom lui est venu d'un haut fait vécu ; on le connaît sans rien lire. */
  named: z.literal(true).optional(),
  /** Sa page dans le wiki, née de son premier haut fait. */
  page: z.string().uuid().optional(),
  /** L'année depuis laquelle la même personne le porte. */
  since: z.number().int().optional(),
  /** V4-411 : sa base, quand aucune fiche de règle ne la porte (une couronne, un sceau) : la ligne n'a alors qu'un nom. */
  base: zCle.optional(),
  /** V4-411 : la panoplie dont il est une pièce ; se sait en lisant son inscription. */
  set: zPieceDePanoplie.optional(),
  /** V4-430 : la gemme sertie dans son chaton (trait `socketed`). */
  gem: zGemme.optional(),
});
export type ObjetFait = z.infer<typeof zObjetFait>;

/** Deux pierres de la même sorte, de la même taille et de la même magie : elles s'empilent. */
export const memeGemme = (a: Gemme | undefined, b: Gemme | undefined): boolean => {
  const lire = (g: Gemme) => JSON.stringify([g.kind, g.cut, g.prop?.key, Object.entries(g.prop?.set ?? {}).sort()]);
  return a !== undefined && b !== undefined && lire(a) === lire(b);
};

/** Toute la magie qu'il porte : la sienne, et celle de sa gemme. Le seul chemin pour la peser ou la jouer. */
export const proprietesDe = (made: Pick<ObjetFait, "props" | "gem">): NonNullable<ObjetFait["props"]> => [...(made.props ?? []), ...(made.gem?.prop ? [made.gem.prop] : [])];

/** Une arme à mécanique sûre : elle ignore Chargement une fois par tour (lue par `attaquesSelonChargement`). */
export const MECANIQUE_SURE = "sure-lock";
