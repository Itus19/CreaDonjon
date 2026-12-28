import { z } from "zod";

/**
 * V4-216 (specs/histoire-du-monde.md §13.4) — Les genres et les causes des
 * bandes, listes fermées : à part de la simulation, pour que les schémas de
 * bloc, la scène et la route les lisent sans la tirer.
 */
export const GENRES_DE_BANDE = ["brigands", "pirates", "mercenaires", "contrebandiers", "pillards"] as const;
export type GenreDeBande = (typeof GENRES_DE_BANDE)[number];

/** Ce qui la fait naître, de la plus lourde à la plus légère. */
export const CAUSES_DE_BANDE = ["licenciement", "famine", "route_mal_gardee", "ruine"] as const;
export type CauseDeBande = (typeof CAUSES_DE_BANDE)[number];

/** Une bande vue d'une ville qu'elle touche : ce qui s'en raconte, et qui l'on y croise. */
export const zBandeDeVille = z.object({
  id: z.string().min(1).max(200),
  genre: z.enum(GENRES_DE_BANDE),
  cause: z.enum(CAUSES_DE_BANDE),
  effectif: z.number().int().min(0),
  /** Le chef du moment, puis ceux qui prendraient sa suite. */
  chefs: z.array(z.string().min(1).max(120)).min(1).max(3),
  /** Sa ville d'origine n'est pas celle-ci : son nom. */
  ville: z.string().min(1).max(200),
  vers: z.array(z.string().min(1).max(200)).max(4),
});
export type BandeDeVille = z.infer<typeof zBandeDeVille>;
