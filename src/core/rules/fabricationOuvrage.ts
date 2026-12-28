import { z } from "zod";

/**
 * V4-89 — L'ouvrage en cours, tel que le bloc `inventory` le garde (choix
 * retenu par l'auteur, PR 266 : sans migration, `docs/SCHEMA.md` §7). Des
 * faits seulement : l'objet visé, le travail fait, les matières payées. Le
 * coût et le nombre de jours se recalculent depuis la fiche (règle 16).
 * À part de `fabrication.ts` pour que le schéma du sac ne tire pas le moteur.
 */

export const OUVRAGES_MAX = 20;

export const zOuvrage = z.object({
  id: z.string().min(1).max(64),
  kind: z.enum(["objet", "potion", "parchemin", "magique"]),
  /** La fiche de l'objet produit (pour un parchemin, celle du Parchemin de sort). */
  key: z.string().min(1).max(120),
  label: z.string().min(1).max(200),
  /** Le sort recopié, pour un parchemin. */
  spell: z.string().min(1).max(120).optional(),
  /** L'objet de base d'un objet magique : sa fiche, et la ligne du sac réservée s'il y était (sinon il a été acheté). */
  base: z.object({ key: z.string().min(1).max(120), item_id: z.string().min(1).max(64).optional() }).optional(),
  /** Le travail fait, en journées-personnes (une journée avec une aide en vaut deux). */
  progress: z.number().int().min(0),
  materials_paid_cp: z.number().int().min(0),
  started_day: z.number().int().min(0),
  last_day: z.number().int().min(0).optional(),
  /** V4-99 : une plante altérée y est entrée ; l'ouvrage donne tant de fois sa quantité. */
  doses: z.number().int().min(2).max(10).optional(),
  /** À la table : l'outil que le MJ a choisi pour un objet hors liste. */
  tool: z.string().min(1).max(120).optional(),
  /** À la table : le nombre d'aides que le MJ permet (une sinon). */
  max_helpers: z.number().int().min(0).max(10).optional(),
});
export type Ouvrage = z.infer<typeof zOuvrage>;

/** Un essai raté de trouver les matières d'un objet magique : pas de nouvel essai avant sept jours. */
export const zEssaiDeMatieres = z.object({ key: z.string().min(1).max(120), location_id: z.string().min(1).max(64), day: z.number().int().min(0) });
export type EssaiDeMatieres = z.infer<typeof zEssaiDeMatieres>;

export const zFabrication = z.object({
  works: z.array(zOuvrage).max(OUVRAGES_MAX),
  checks: z.array(zEssaiDeMatieres).max(50).optional(),
});
export type Fabrication = z.infer<typeof zFabrication>;

