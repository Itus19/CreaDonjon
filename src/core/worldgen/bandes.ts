import { z } from "zod";

/**
 * V4-216 (specs/histoire-du-monde.md §13.4) — Les genres et les causes des
 * bandes, listes fermées : à part de la simulation, pour que les schémas de
 * bloc, la scène et la route les lisent sans la tirer.
 */
export const GENRES_DE_BANDE = ["brigands", "pirates", "mercenaires", "contrebandiers", "pillards", "herders", "hunters", "seafarers", "fugitifs"] as const;
export type GenreDeBande = (typeof GENRES_DE_BANDE)[number];

/** V4-277 — les peuples sans ville : pasteurs, chasseurs, gens de mer. Ils ont la forme d'une bande, mais ils troquent. */
export type GenreDePeuple = "herders" | "hunters" | "seafarers";
export const estUnPeuple = (genre: GenreDeBande): genre is GenreDePeuple => genre === "herders" || genre === "hunters" || genre === "seafarers";
/** Comptés à part des bandes armées. */
export const PEUPLES_SANS_VILLE_MAX = 16;
/** Au-delà, on compte par maisons ; en dessous, personne ne commande (`specs/societes.md` §2.3). */
const SANS_MAISONS = 400;
export const formeDUnPeuple = (effectif: number): "bands" | "lineages" => (effectif < SANS_MAISONS ? "bands" : "lineages");

/** Ce qui la fait naître, de la plus lourde à la plus légère. */
export const CAUSES_DE_BANDE = ["licenciement", "famine", "route_mal_gardee", "ruine", "mode_de_vie", "fuite"] as const;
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
