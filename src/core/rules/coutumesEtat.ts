import { z } from "zod";
import { CLES_DE_PRATIQUES } from "../worldgen/coutumes";
import { GESTES_DE_FETE } from "../worldgen/culture/gestesDeFete";

/**
 * V4-271 (`specs/societes.md` §1.12) — ce qu'une partie retient du personnage
 * devant les coutumes : par ville, l'excuse déjà donnée, ce qu'on lui a déjà
 * fait remarquer et le froid qui en reste ; et les personnes qui l'ont reçu
 * comme hôte. Gardé dans la scène (champ facultatif, aucune migration), donc
 * défait par « Annuler ce tour ». Module PUR.
 */
const zId = z.string().min(1).max(200);
const zJour = z.number().int().min(0);
const zPratiqueCle = z.string().refine((s) => (CLES_DE_PRATIQUES as readonly string[]).includes(s));

export const zVilleVue = z.object({
  /** On l'a déjà repris une fois : l'excuse de l'étranger ne sert pas deux fois (§1.3). */
  excuse: z.literal(true).optional(),
  /** Ce que la ville a de singulier lui a déjà sauté aux yeux. */
  vue: z.literal(true).optional(),
  /** Le dernier jour où chaque manquement a été relevé : on ne le redit pas à chaque tour. */
  releves: z.partialRecord(zPratiqueCle, zJour),
  /** Un manquement que la loi punit et qui dure : on l'a prévenu, à cette heure absolue. */
  prevenus: z.partialRecord(zPratiqueCle, zJour).optional(),
  /** Le premier abord plus froid, et jusqu'à quel jour. */
  froid: z.object({ force: z.number().int().min(1).max(60), jusqua: zJour }).optional(),
  /** On lui a déjà offert le toit d'office. */
  riteDit: z.literal(true).optional(),
  /** Ce qu'on fête aujourd'hui, lu une fois par jour de jeu : le nom de la fête, et si l'on chôme ou jeûne. */
  fetes: z.object({ jour: zJour, noms: z.array(z.string().min(1).max(200)).max(6), gestes: z.array(z.enum(GESTES_DE_FETE)).max(GESTES_DE_FETE.length) }).optional(),
});
export type VilleVue = z.infer<typeof zVilleVue>;

export const HOTES_MAX = 20;
export const zCoutumesDuPersonnage = z.object({
  villes: z.record(zId, zVilleVue),
  /** Le rite qu'on lui propose, et qui attend sa réponse. */
  rite: z.object({ entityId: zId, nom: zId, cityId: zId, jour: zJour }).optional(),
  /** Qui l'a reçu : tant que le lien tient, cette personne ne lui nuit pas. */
  hotes: z.array(z.object({ entityId: zId, nom: zId, cityId: zId, jour: zJour })).max(HOTES_MAX),
});
export type CoutumesDuPersonnage = z.infer<typeof zCoutumesDuPersonnage>;
export const sansCoutumes = (): CoutumesDuPersonnage => ({ villes: {}, hotes: [] });
