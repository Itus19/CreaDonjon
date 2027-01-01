import { z } from "zod";
import { SAVOIRS } from "../worldgen/savoirs";

/**
 * V4-345 (`specs/societes.md` §8.8) — ce que la scène garde de ce qu'un
 * personnage apprend : la leçon en cours, les savoirs qu'il tient, les langues
 * qu'il lit, les outils qu'on lui a appris, et les villes où il a porté un
 * savoir. À part de la règle (`etudes.ts`). Module PUR.
 */

const zId = z.string().min(1).max(200);
const zJour = z.number().int().min(0);
const zSavoir = z.enum(SAVOIRS);
/** `from` : le peuple dont est né celui qui la parle (V4-375). `mix`, `dead` (V4-381) : sa seconde mère, et l'année où plus aucune ville ne la parlait. */
export const zLangueEcrite = z.object({ key: zId, name: z.string().min(1).max(200), from: zId.optional(), mix: zId.optional(), dead: z.number().int().optional() });
export type LangueEcrite = z.infer<typeof zLangueEcrite>;

/** Qui enseigne (§8.8). `neighbours` : ce que tout le monde sait ici. */
export const ENSEIGNANTS = ["guild", "temple", "people", "master", "school", "neighbours"] as const;
export type QuiEnseigne = (typeof ENSEIGNANTS)[number];

export const zLecon = z.object({
  quoi: z.discriminatedUnion("genre", [z.object({ genre: z.literal("savoir"), savoir: zSavoir, garde: z.boolean() }), z.object({ genre: z.literal("langue"), langue: zLangueEcrite })]),
  par: z.enum(ENSEIGNANTS),
  cityId: zId,
  jours: z.number().int().min(1).max(400),
  faits: z.number().int().min(0).max(400),
  /** Le prix d'une journée de leçon. */
  prixCp: z.number().int().min(0),
});
export type Lecon = z.infer<typeof zLecon>;

export const zEtudes = z.object({
  jour: zJour,
  lecon: zLecon.optional(),
  /** Les savoirs qu'il tient ; `garde` : là où il l'a appris, on le garde, et le livrer se paie. `cityId` absent : lu dans un livre. */
  savoirs: z.array(z.object({ savoir: zSavoir, jour: zJour, cityId: zId.optional(), garde: z.boolean() })).max(40),
  langues: z.array(zLangueEcrite).max(40),
  /** V4-383 : les inscriptions recopiées sans savoir les lire : de quel lieu, dans quelle langue. Ce qu'elles disent reste au serveur. */
  copies: z.array(z.object({ from: z.string().min(1).max(240), nom: z.string().min(1).max(200), language: zLangueEcrite })).max(12).optional(),
  /** Les clés d'outils du SRD dont on lui a appris la maîtrise. */
  outils: z.array(z.string().min(1).max(80)).max(40),
  /** Les savoirs qu'il a fait naître, et où. `an` : l'année du monde. */
  portes: z.array(z.object({ cityId: zId, savoir: zSavoir, jour: zJour, an: z.number().int() })).max(60),
});
export type Etudes = z.infer<typeof zEtudes>;

/** Un livre ancien : d'où il vient et dans quelle langue. Ce qu'il porte ne s'écrit nulle part avant d'être lu (règle 5). */
export const zLivre = z.object({
  /** Le lieu d'aventure de l'histoire où il dormait. */
  from: z.string().min(1).max(240),
  language: zLangueEcrite,
  read: z.union([z.object({ kind: z.literal("knowledge"), knowledge: zSavoir }), z.object({ kind: z.literal("spell"), spell: z.string().min(1).max(120) }), z.object({ kind: z.enum(["recipe", "fact"]) })]).optional(),
});
export type Livre = z.infer<typeof zLivre>;
