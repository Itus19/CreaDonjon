import { z } from "zod";

/**
 * V4-339 — la forme de ce que la scène garde des milieux rencontrés. À part de
 * la règle (`milieux.ts`) : l'état d'une scène se lit aussi dans le navigateur,
 * qui n'a que faire du marché noir et de l'histoire du monde. Module PUR.
 */

export const CRANS_DE_CONFIANCE = ["outsider", "introduced", "tested", "trusted"] as const;
export type CranDeConfiance = (typeof CRANS_DE_CONFIANCE)[number];
export const rangDeConfiance = (c: CranDeConfiance): number => CRANS_DE_CONFIANCE.indexOf(c);

/** Les actes qu'un milieu demande avant de se fier à quelqu'un (liste fermée, §6.7). */
export const EPREUVES = ["carry", "shelter", "silence", "pay"] as const;
export type Epreuve = (typeof EPREUVES)[number];

const zId = z.string().min(1).max(200);
const zJour = z.number().int().min(0);

export const zMilieu = z.object({
  cityId: zId,
  /** `cleDeLInterdit` : « vice:gambling », « faith:… ». */
  ban: zId,
  /** Le nom de la foi ou du peuple, tel que la ville le dit ; `null` quand la clé suffit. */
  nom: z.string().min(1).max(200).nullable(),
  confiance: z.enum(CRANS_DE_CONFIANCE),
  /** Depuis quel jour ce cran tient. */
  jour: zJour,
  /** Qui répond du personnage ; il paie aussi, si l'on trahit. */
  contact: z.object({ id: zId.nullable(), nom: z.string().min(1).max(200) }).nullable(),
  epreuve: z.object({ acte: z.enum(EPREUVES), jour: zJour, montantCp: z.number().int().min(0) }).optional(),
  /** Le jour de la dernière visite : une seule compte par jour. */
  visite: zJour.optional(),
  /** Jusqu'à ce jour, la garde payée regarde ailleurs. */
  couvert: zJour.optional(),
});
export type Milieu = z.infer<typeof zMilieu>;

/** Une trahison : ce que le milieu retient du personnage, et la rafle qui l'a suivie. */
export const zMarque = z.object({ cityId: zId, ban: zId, jour: zJour });
export type Marque = z.infer<typeof zMarque>;

export const RENCONTRES_MAX = 20;
export const MARQUES_MAX = 12;
export const zMilieux = z.object({
  rencontres: z.array(zMilieu).max(RENCONTRES_MAX),
  marques: z.array(zMarque).max(MARQUES_MAX),
  /** Une recherche par jour, par ville et par interdit. */
  cherche: zMarque.optional(),
});
export type Milieux = z.infer<typeof zMilieux>;
export const milieuxVides = (): Milieux => ({ rencontres: [], marques: [] });
