import { z } from "zod";
import { GENRES_D_AFFICHE, type Rang } from "./rangs";

/**
 * V4-354 — ce que la scène garde des autres compagnies. À part de
 * `compagniesRivales.ts` : la scène lit cette forme, et ne doit pas charger
 * avec elle les noms et l'histoire du monde (import en boucle). Module PUR.
 */
const zRang = z.number().int().min(0).max(6).transform((n) => n as Rang);
const zPartie = z.object({
  compagnie: z.string().min(1),
  nom: z.string().min(1).max(80),
  rang: zRang,
  meneur: z.string().min(1).max(120),
  /** L'affiche prise. */
  source: z.string().min(1).max(300),
  titre: z.string().min(1).max(80),
  rangDeLaQuete: zRang,
  genre: z.enum(GENRES_D_AFFICHE),
  affaire: z.object({ genre: z.enum(["menace", "intrigue"]), seed: z.number().int().nonnegative() }).optional(),
  /** La page du lieu où elle va, quand on la connaît. */
  lieu: z.string().min(1).optional(),
  force: z.number().int().nonnegative().optional(),
  cityId: z.string().min(1),
  depuis: z.number().int().min(0),
  fin: z.number().int().min(0),
});
export type PartieEnCours = z.infer<typeof zPartie>;
const zPerdue = z.object({ compagnie: z.string().min(1), nom: z.string().min(1).max(80), titre: z.string().min(1).max(80), rang: zRang, membre: z.object({ id: z.string().min(1), nom: z.string().min(1).max(120) }), ou: z.string().min(1), depuis: z.number().int().min(0) });
export type CompagniePerdue = z.infer<typeof zPerdue>;

export const PARTIES_MAX = 24;
export const PERDUES_MAX = 6;
export const FAITES_MAX = 40;
export const zRivales = z.object({
  /** Le dernier jour vécu, par maison. */
  jours: z.record(z.string(), z.number().int().min(0)).refine((r) => Object.keys(r).length <= FAITES_MAX),
  parties: z.array(zPartie).max(PARTIES_MAX),
  perdues: z.array(zPerdue).max(PERDUES_MAX),
  /** Les affiches qu'elles ont honorées : on ne les recloue pas avant ce jour. */
  faites: z.array(z.object({ source: z.string().min(1).max(300), jusqua: z.number().int().min(0), /** V4-357 : qui l'a honorée, pour lire son passage dans un lieu. */ par: z.object({ nom: z.string().min(1).max(80), rang: zRang }).optional() })).max(FAITES_MAX),
  /** Les compagnies défaites, qu'on ne reverra pas. */
  finies: z.array(z.string().min(1)).max(FAITES_MAX),
});
export type Rivales = z.infer<typeof zRivales>;
export const SANS_RIVALES: Rivales = { jours: {}, parties: [], perdues: [], faites: [], finies: [] };
