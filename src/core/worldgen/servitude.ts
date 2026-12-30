import { z } from "zod";

/**
 * V4-219 (specs/histoire-du-monde.md §13.6) — la servitude, ce qui en est
 * commun à l'histoire et au jeu : ses huit formes, ce qu'un État en admet, et
 * ce qu'une ville en montre au présent. Module PUR.
 */

/** Liste fermée, validée par l'auteur le 20 décembre 2026, dans l'ordre des données gardées : on ajoute à la fin, on ne retire jamais. */
export const FORMES_DE_SERVITUDE = ["chattel", "serfdom", "debt_bondage", "indenture", "penal_labour", "corvee", "war_captives", "temple_servitude"] as const;
export type FormeDeServitude = (typeof FORMES_DE_SERVITUDE)[number];
export const RANG_DE_FORME = Object.fromEntries(FORMES_DE_SERVITUDE.map((f, r) => [f, r])) as Record<FormeDeServitude, number>;

/** Les formes dures : une personne y est prise, tenue et souvent vendue. Les autres sont des statuts de la société, pas des flux. */
export const FORMES_DURES = ["chattel", "war_captives", "penal_labour"] as const satisfies readonly FormeDeServitude[];

/** Ce que la loi d'un État fait d'une forme. */
export const INTERDITE = 0;
export const TOLEREE = 1;
export const ADMISE = 2;
export type StatutDeForme = typeof INTERDITE | typeof TOLEREE | typeof ADMISE;

/** Ouvert : on y vend des gens au grand jour. Caché : la loi l'interdit ou n'en veut rien savoir, et la traite passe au marché noir. */
export const MARCHES_AUX_CAPTIFS = ["none", "open", "hidden"] as const;
export type MarcheAuxCaptifs = (typeof MARCHES_AUX_CAPTIFS)[number];

/** La part d'une ville tenue par une forme dure, au plus. */
export const PART_ASSERVIE_MAX = 0.5;

export const zLoiDeServitude = z.array(z.number().int().min(INTERDITE).max(ADMISE)).length(FORMES_DE_SERVITUDE.length);

/** La servitude d'une ville au présent : la loi de son État, la part de gens tenus (en centièmes, jamais montrée en nombre), d'où vient le plus grand nombre, et son marché. */
export const zServitudePresente = z.object({
  law: zLoiDeServitude,
  share: z.number().int().min(0).max(100 * PART_ASSERVIE_MAX),
  origin: z.string().min(1).max(200).nullable(),
  market: z.enum(MARCHES_AUX_CAPTIFS),
});
export type ServitudePresente = z.infer<typeof zServitudePresente>;

/** Ce que la loi fait de cette forme. */
export const statutDeForme = (loi: readonly number[], f: FormeDeServitude): StatutDeForme => (loi[RANG_DE_FORME[f]] ?? INTERDITE) as StatutDeForme;
/** Aucune forme dure n'y est permise, même du bout des lèvres. */
export const interditTout = (loi: readonly number[]): boolean => FORMES_DURES.every((f) => statutDeForme(loi, f) === INTERDITE);
/** Une forme dure au moins y est dans l'ordre des choses. */
export const admetUneFormeDure = (loi: readonly number[]): boolean => FORMES_DURES.some((f) => statutDeForme(loi, f) === ADMISE);
