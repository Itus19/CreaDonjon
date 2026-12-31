import { z } from "zod";
import { zParler } from "../worldgen/parlers";

/**
 * V4-375 — les langues d'un personnage, dans la scène. À part de la règle
 * (`langues.ts`) : `scene.ts` ne lit que ce fichier. Module PUR.
 */

export const SORTS_DES_LANGUES = ["understands", "speaks"] as const;

/** V4-379 — les groupes dont l'intérêt fait pencher une traduction. */
export const GROUPES_QUI_TRADUISENT = ["merchants", "power", "faith"] as const;
export type GroupeQuiTraduit = (typeof GROUPES_QUI_TRADUISENT)[number];

/** Les langues de qui le suit, fixées le jour de la rencontre : elles ne changent pas avec la ville. */
export const zLanguesDeLaSuite = z.object({ langues: z.array(zParler).max(12), groupe: z.enum(GROUPES_QUI_TRADUISENT).optional() });

export const zLanguesDuPersonnage = z.object({
  /** Celle de son peuple. */
  origine: zParler,
  /** La langue de commerce de sa région de départ. */
  commerce: zParler.optional(),
  /** Celles qu'il a dites connaître, une par langue de règles libre de sa fiche. */
  choisies: z.array(zParler).max(20),
  /** Les langues de règles de sa fiche, hors le commun. */
  regles: z.array(z.string().min(1).max(60)).max(20),
  /** V4-420 : le nom de celles de `regles` que son jeu de règles ajoute au SRD. */
  ajoutees: z.array(zParler).max(20).optional(),
  /** V5-48 : dans un jeu de règles sans classes, les heures de chaque langue (sa clé), relues de sa pratique à chaque tour ; absent avec des classes. */
  heures: z.record(z.string().min(1).max(200), z.number().min(0)).optional(),
  /** Un sort qui fait tout comprendre, ou tout comprendre et parler. */
  sort: z.enum(SORTS_DES_LANGUES).optional(),
  /** V4-379 : par personne qui le suit (interprète, compagnie). */
  suite: z.record(z.string().min(1).max(200), zLanguesDeLaSuite).optional(),
  /** Un interprète loué au forfait avant V4-379 : où, et le dernier jour payé. Ses jours restent dus. */
  interprete: z.object({ cityId: z.string().min(1).max(200), jusqua: z.number().int().min(0) }).optional(),
  /** Les villes dont on lui a dit la langue. */
  dites: z.array(z.string().min(1).max(200)).max(80),
  /** V4-382 : les villes dont les langues ont leur page au wiki. */
  notees: z.array(z.string().min(1).max(200)).max(80).optional(),
});
export type LanguesDuPersonnage = z.infer<typeof zLanguesDuPersonnage>;
