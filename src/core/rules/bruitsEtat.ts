import { z } from "zod";
import { VOIX } from "../worldgen/voixListe";

/**
 * V4-348 — ce que la partie garde des bruits. Module à part, et léger : la
 * scène le lit, et ce qui calcule un bruit (`bruits.ts`) lit la scène.
 */

/** De qui ou de quoi parle un bruit (liste fermée). `affaire` : de personne, nul ne le dément ni n'en cherche l'auteur. */
export const GENRES_DE_SUJET = ["power", "faith", "guild", "person", "matter"] as const;
export type GenreDeSujet = (typeof GENRES_DE_SUJET)[number];

const zId = z.string().min(1).max(200);
const zJour = z.number().int().min(0);

export const zBruit = z.object({
  id: zId,
  /** Qui l'a lancé : le personnage ou une autre personne, par la même fonction. */
  par: z.enum(["pc", "npc"]),
  auteur: z.object({ id: zId.nullable(), nom: z.string().min(1).max(200) }),
  sujet: z.object({ genre: z.enum(GENRES_DE_SUJET), id: zId.nullable(), nom: z.string().min(1).max(200) }),
  dit: z.string().min(1).max(200),
  /** Ce que le moteur sait, et ne dit jamais à l'écran. */
  vrai: z.boolean(),
  /** Il fait du tort à son sujet, ou il le flatte. */
  blesse: z.boolean(),
  voix: z.enum(VOIX),
  cityId: zId,
  /** La ville sur la carte, pour l'histoire ; `null` hors carte. */
  siteId: zId.nullable(),
  ville: z.string().min(1).max(120),
  /** Une lettre n'atteint que cette ville. */
  vers: zId.optional(),
  /** L'heure de jeu où il est parti. */
  heure: z.number().int(),
  /** Un bruit qu'on a voulu étouffer, et qui s'est su, pèse double. */
  force: z.union([z.literal(1), z.literal(2)]),
  dementi: z.object({ jour: zJour, par: z.enum(["pc", "target"]), tenu: z.boolean() }).optional(),
  /** On a fait taire qui le disait, depuis ce jour. */
  etouffe: zJour.optional(),
  /** L'enquête : un indice, deux indices, et l'on sait. */
  indices: z.number().int().min(0).max(2),
  /** Le jour où son sujet a su de qui il venait ; `regle` : il l'a fait payer. */
  decouvert: zJour.optional(),
  regle: z.boolean().optional(),
  /** La ville contestait une loi de son pouvoir quand il est parti : il pousse ou freine l'affaire. */
  conteste: z.boolean().optional(),
  /** L'histoire l'a déjà compté. */
  compte: z.boolean().optional(),
});
export type Bruit = z.infer<typeof zBruit>;

export const BRUITS_MAX = 24;
export const zBruits = z.object({
  liste: z.array(zBruit).max(BRUITS_MAX),
  /** La dernière semaine passée au crible. */
  semaine: z.number().int(),
  /** Un essai par jour et par bruit au même endroit : ce qu'on a tenté en vain. */
  essai: z.object({ cityId: zId, jour: zJour, geste: z.string().min(1).max(20) }).optional(),
});
export type Bruits = z.infer<typeof zBruits>;
