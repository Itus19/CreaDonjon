import { z } from "zod";
import { zBlockReference } from "./reference";

/**
 * V4-382 (`specs/societes.md` §1.10 sexies) — bloc « Langue », sur la page
 * d'une langue que le personnage a entendue : laquelle, et dans quelles villes.
 * C'est un souvenir daté, comme « Espèce » (V4-76). Sa force, sa parenté et son
 * histoire se lisent dans le monde à l'ouverture de la page
 * (`pageDUneLangue.ts`) et ne sont jamais gardées ici (règle 16). Le moteur
 * l'écrit ; il est hors palette.
 */

export const LANGUAGE_PLACES_MAX = 80;

const zVilleEntendue = z.object({
  place: zBlockReference,
  name: z.string().min(1).max(200),
  /** Le jour de jeu où il l'a entendue là pour la première fois. */
  day: z.number().int(),
  /** Ce jour, dans le calendrier du monde ; `null` sans calendrier réglé. */
  date: z.string().trim().min(1).max(80).nullable(),
});
export type VilleEntendue = z.infer<typeof zVilleEntendue>;

export const zLanguageBlockData = z.object({
  __v: z.literal(1),
  /** La clé de la langue : un peuple du monde, ou une langue des règles. */
  key: z.string().min(1).max(200),
  /** Son nom, tel qu'on le lui a dit. */
  name: z.string().min(1).max(200),
  heard: z.array(zVilleEntendue).max(LANGUAGE_PLACES_MAX),
});
export type LanguageBlockData = z.infer<typeof zLanguageBlockData>;

export const DEFAULT_LANGUAGE_BLOCK_DATA: LanguageBlockData = { __v: 1, key: "common", name: "Commun", heard: [] };

/** Il l'entend dans cette ville ; `null` : il l'y a déjà entendue, ou la page est pleine. */
export function entendreIci(data: LanguageBlockData, ici: VilleEntendue): LanguageBlockData | null {
  const deja = data.heard.some((h) => h.place.kind === "entity" && ici.place.kind === "entity" && h.place.id === ici.place.id);
  return deja || data.heard.length >= LANGUAGE_PLACES_MAX ? null : { ...data, heard: [...data.heard, ici] };
}
