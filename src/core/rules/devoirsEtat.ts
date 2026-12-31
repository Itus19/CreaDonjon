import { z } from "zod";

/**
 * V4-342 (`specs/societes.md` §7.8) — la forme de ce que la scène garde des
 * devoirs d'un personnage : son impôt, l'appel aux armes, son engagement. À
 * part de la règle (`devoirs.ts`), comme les milieux : l'état d'une scène se
 * lit aussi dans le navigateur. Module PUR.
 */

const zId = z.string().min(1).max(200);
const zJour = z.number().int().min(0);
const zCp = z.number().int().min(0);
const zNombre = z.number().int().min(0).max(1_000);

/** Appelé à la guerre ; à la solde d'un État ; dans une compagnie ; lié par serment à une maison. */
export const GENRES_DE_SERVICE = ["called", "paid", "mercenaries", "sworn"] as const;
export type GenreDeService = (typeof GENRES_DE_SERVICE)[number];

export const zServiceDArmes = z.object({
  genre: z.enum(GENRES_DE_SERVICE),
  cityId: zId,
  depuis: zJour,
  /** Combien de journées il doit ; `null` : tant que la guerre dure, ou sans terme. */
  jours: zNombre.nullable(),
  faits: z.number().int().min(0),
  /** Journées de suite sans paraître. */
  absent: zNombre,
  soldeCp: zCp,
  /** La solde que l'armée lui doit encore. */
  duCp: zCp,
});
export type ServiceDArmes = z.infer<typeof zServiceDArmes>;

export const zDevoirs = z.object({
  jour: zJour,
  /** Là où il tient un logis, depuis quel jour, et quand vient le prochain impôt. */
  habite: z.object({ cityId: zId, depuis: zJour, prochain: zJour }).nullable(),
  /** L'impôt réclamé : une somme, ou des journées (`jours` au-dessus de 0) dont `montantCp` est le rachat. */
  impot: z.object({ cityId: zId, montantCp: zCp, jours: zNombre, faits: zNombre, enCours: z.literal(true).optional(), limite: zJour }).optional(),
  appel: z.object({ cityId: zId, limite: zJour, jure: z.literal(true).optional() }).optional(),
  /** Les guerres pour lesquelles il a déjà été appelé : une fois chacune. */
  guerres: z.array(z.string().min(1).max(400)).max(20),
  service: zServiceDArmes.optional(),
  /** Le jour où les prix du soin lui ont été dits, et celui de son dernier soin. */
  soin: z.object({ annonce: z.object({ cityId: zId, jour: zJour }).optional(), jour: zJour.optional() }).optional(),
});
export type Devoirs = z.infer<typeof zDevoirs>;
