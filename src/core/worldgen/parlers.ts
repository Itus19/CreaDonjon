import { z } from "zod";

/**
 * V4-375 (`specs/societes.md` §1.10) — qui comprend qui. Une langue est celle
 * d'un peuple ; ce fichier dit celles qu'on entend dans une ville, et ce qu'un
 * peuple comprend d'un autre. Rien au réglage `langues` simple. Module PUR et
 * léger : la scène le lit.
 */

/** `simple` : tout le monde se comprend. `rules` : le commun, et la langue de chaque espèce (`languesDesRegles.ts`). `peoples` : chaque peuple a sa langue. */
export const CRANS_DE_LANGUES = ["simple", "rules", "peoples"] as const;

/** Une langue : la clé et le nom du peuple qui la parle, et le peuple dont il est né. */
export const zParler = z.object({ key: z.string().min(1).max(200), name: z.string().min(1).max(200), from: z.string().min(1).max(200).optional() });
export type Parler = z.infer<typeof zParler>;

/** Les langues d'une ville, sur sa page. */
export const zParlersDeVille = z.object({
  /** Celle du peuple le plus nombreux. */
  people: zParler,
  /** Celles des autres peuples qui y comptent. */
  others: z.array(zParler).max(6).optional(),
  /** Celle du peuple qui règne. */
  court: zParler.optional(),
  /** Celle de commerce de sa région : l'État qui y fait le plus de négoce. */
  trade: zParler.optional(),
  /** Celle de sa première foi : la ville où la religion est née. */
  cult: zParler.optional(),
  /** Les langues de règles liées à une espèce, attachées à son peuple le plus ancien ; les mêmes dans tout le monde. */
  scholarly: z.array(z.object({ rule: z.string().min(1).max(60), key: z.string().min(1).max(200) })).max(12).optional(),
  /** V4-376 : ce sont les langues des règles ; le commun y suffit, et la langue des gens d'ici se parle entre soi. */
  rules: z.literal(1).optional(),
  /** V4-376 : un hameau sans route, où le commun ne passe qu'à demi. Au cran des règles seulement. */
  isolated: z.literal(1).optional(),
});
export type ParlersDeVille = z.infer<typeof zParlersDeVille>;

/** Ce qu'on comprend : tout, à demi, rien. */
export const COMPREHENSIONS = ["none", "half", "fluent"] as const;
export type Comprehension = (typeof COMPREHENSIONS)[number];

/** Une langue fille et sa mère se comprennent à demi, et deux sœurs aussi (V4-377). */
export const parentes = (a: Parler, b: Parler): boolean => a.from === b.key || b.from === a.key || (a.from !== undefined && a.from === b.from);

/** Ce que comprend d'une langue qui parle celles-ci. */
export const comprend = (langue: Parler, connues: readonly Parler[]): Comprehension => (connues.some((c) => c.key === langue.key) ? "fluent" : connues.some((c) => parentes(c, langue)) ? "half" : "none");

/** Les langues qu'on entend dans cette ville, chacune une fois : celle des gens d'abord. */
export function parlersDIci(v: ParlersDeVille): Parler[] {
  const vues = new Set<string>();
  return [v.people, v.trade, v.court, v.cult, ...(v.others ?? [])].filter((x): x is Parler => x !== undefined && !vues.has(x.key) && vues.add(x.key) !== undefined);
}
