import { z } from "zod";

/**
 * V4-401 (specs/butin-procedural.md §2, ADR 0218) — la recette d'un objet assemblé, gardée sur la ligne du sac. Rien de
 * dérivé n'y vit (règle 16) : la valeur, la capacité, la rareté et les modificateurs se recalculent d'après les tables.
 */
export const FACTURES = ["crude", "common", "careful", "fine", "master", "masterpiece"] as const;
export type Facture = (typeof FACTURES)[number];

const zCle = z.string().regex(/^[a-z][a-z0-9_]{0,59}$/);
const zReglages = z.record(zCle, z.union([z.number(), z.string().max(120)]));

export const zObjetFait = z.strictObject({
  /** La matière (`data/butin/matieres.json`) ; une clé inconnue se lit comme la matière courante de la base. */
  material: zCle,
  /** Un reste précis : `beast:<clé>`, ou l'id d'une créature nommée. */
  material_from: z.string().min(1).max(120).optional(),
  craft: z.enum(FACTURES),
  /** Les traits de facture ; un trait peut porter un repère (`ornate:<id de l'événement gravé>`). */
  traits: z.array(z.string().regex(/^[a-z][a-z0-9_]{0,59}(?::\S{1,120})?$/)).max(3).optional(),
  props: z.array(z.strictObject({ key: zCle, set: zReglages.optional(), known: z.literal(true).optional(), awakened: z.literal(true).optional() })).max(8).optional(),
  flaws: z.array(z.strictObject({ key: zCle, set: zReglages.optional(), known: z.literal(true).optional() })).max(4).optional(),
  /** La provenance : `town:<id>@<année>` ou `figure:<id>`. */
  origin: z.string().min(1).max(160).optional(),
  maker: z.string().min(1).max(160).optional(),
  seed: z.number().int(),
  name: z.string().min(1).max(200).optional(),
  deeds: z.array(z.strictObject({ year: z.number().int(), kind: zCle, ref: z.string().min(1).max(160).optional() })).max(12).optional(),
});
export type ObjetFait = z.infer<typeof zObjetFait>;

/** Une arme à mécanique sûre : elle ignore Chargement une fois par tour (lue par `attaquesSelonChargement`). */
export const MECANIQUE_SURE = "sure-lock";
