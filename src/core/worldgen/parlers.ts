import { z } from "zod";

/**
 * V4-375 (`specs/societes.md` §1.10) — qui comprend qui. Une langue est celle
 * d'un peuple ; ce fichier dit celles qu'on entend dans une ville, et ce qu'un
 * peuple comprend d'un autre. Rien au réglage `langues` simple. Module PUR et
 * léger : la scène le lit.
 */

/** `simple` : tout le monde se comprend. `rules` : le commun, et la langue de chaque espèce (`languesDesRegles.ts`). `peoples` : chaque peuple a sa langue. */
export const CRANS_DE_LANGUES = ["simple", "rules", "peoples"] as const;

/** Faut-il comprendre pour lire, dans ce monde ? */
export const lesLanguesComptent = (monde: { langues?: (typeof CRANS_DE_LANGUES)[number] | undefined }): boolean => monde.langues === "rules" || monde.langues === "peoples";

/**
 * Une langue : la clé et le nom du peuple qui la parle, et le peuple dont il est
 * né. V4-381 : une langue née dans l'histoire a son propre nom ; `from` est sa
 * mère, `mix` sa seconde mère si deux langues l'ont faite, `dead` l'année où
 * plus aucune ville ne la parlait.
 */
export const zParler = z.object({
  key: z.string().min(1).max(200),
  name: z.string().min(1).max(200),
  from: z.string().min(1).max(200).optional(),
  mix: z.string().min(1).max(200).optional(),
  dead: z.number().int().optional(),
});
export type Parler = z.infer<typeof zParler>;

/** V4-381 — la clé d'une langue née dans l'histoire : son rang dans la liste des langues du monde, d'où aucune ne sort. Elle ne nomme aucun peuple. */
const NEE = "langue:";
export const cleDeLangueNee = (rang: number): string => `${NEE}${rang}`;
export const estUneLangueNee = (cle: string): boolean => cle.startsWith(NEE);

/** V4-380 (§1.10 bis) — ce que pèse une langue au présent : première du négoce d'une région et en hausse, tenue, en baisse, sans plus une ville. */
export const FORCES_DE_LANGUE = ["dominant", "established", "receding", "dead"] as const;
export type ForceDeLangue = (typeof FORCES_DE_LANGUE)[number];

/** V4-425 (§1.10 septies) — ce qu'un État fait des langues de ses gens : il les reconnaît, laisse faire, impose la sienne dans la loi, interdit les autres. Le rang est gardé : on ajoute à la fin. */
export const POLITIQUES_DES_LANGUES = ["recognized", "tolerated", "official", "forbidden"] as const;
export type PolitiqueDesLangues = (typeof POLITIQUES_DES_LANGUES)[number];

/** Les langues d'une ville, sur sa page. */
export const zParlersDeVille = z.object({
  /** Celle que le plus de gens d'ici parlent à la maison. */
  people: zParler,
  /** Les autres qu'on y parle à la maison. */
  others: z.array(zParler).max(6).optional(),
  /** V4-382 : la part des gens qui parlent chez eux chacune, en dixièmes, dans l'ordre de `people` puis `others`. 0 : moins d'une personne sur vingt. */
  shares: z.array(z.number().int().min(0).max(10)).max(7).optional(),
  /** Celle de la capitale. */
  court: zParler.optional(),
  /** Celle de commerce de sa région : la plus pesée par le négoce de ses villes. */
  trade: zParler.optional(),
  /** Celle de sa première foi : la ville où la religion est née. */
  cult: zParler.optional(),
  /** Les langues de règles liées à une espèce, attachées à son peuple le plus ancien ; les mêmes dans tout le monde. */
  scholarly: z.array(z.object({ rule: z.string().min(1).max(60), key: z.string().min(1).max(200), /** V4-381 : son nom et l'année de sa mort, quand plus aucune ville ne la parle. */ name: z.string().min(1).max(200).optional(), dead: z.number().int().optional() })).max(12).optional(),
  /** V4-425 : ce que la loi d'ici fait des langues ; absente, elle n'en dit rien. */
  policy: z.enum(POLITIQUES_DES_LANGUES).optional(),
  /** V4-376 : ce sont les langues des règles ; le commun y suffit, et la langue des gens d'ici se parle entre soi. */
  rules: z.literal(1).optional(),
  /** V4-376 : un hameau sans route, où le commun ne passe qu'à demi. Au cran des règles seulement. */
  isolated: z.literal(1).optional(),
});
export type ParlersDeVille = z.infer<typeof zParlersDeVille>;

/** Ce qu'on comprend : tout, à demi, rien. */
export const COMPREHENSIONS = ["none", "half", "fluent"] as const;
export type Comprehension = (typeof COMPREHENSIONS)[number];

const meres = (l: Parler): string[] => [l.from, l.mix].filter((x) => x !== undefined);
/** Une langue fille et sa mère se comprennent à demi, comme un parler mêlé et chacune de ses deux mères (V4-381) ; et deux sœurs aussi (V4-377). */
export const parentes = (a: Parler, b: Parler): boolean => {
  const [da, db] = [meres(a), meres(b)];
  return da.includes(b.key) || db.includes(a.key) || da.some((x) => db.includes(x));
};

/** Ce que comprend d'une langue qui parle celles-ci. */
export const comprend = (langue: Parler, connues: readonly Parler[]): Comprehension => (connues.some((c) => c.key === langue.key) ? "fluent" : connues.some((c) => parentes(c, langue)) ? "half" : "none");

/** V4-425 — la langue des gens d'ici quand la loi l'interdit : en public on parle celle de la cour, chez soi la sienne. */
export const langueInterdite = (v: ParlersDeVille): Parler | null => (v.policy === "forbidden" && v.court && v.court.key !== v.people.key ? v.people : null);

/** La langue qu'on parle dans la rue. */
export const languePublique = (v: ParlersDeVille): Parler => (langueInterdite(v) ? v.court! : v.people);

/** Les langues qu'on entend dans cette ville, chacune une fois : celle des gens d'abord. */
export function parlersDIci(v: ParlersDeVille): Parler[] {
  const vues = new Set<string>();
  return [v.people, v.trade, v.court, v.cult, ...(v.others ?? [])].filter((x): x is Parler => x !== undefined && !vues.has(x.key) && vues.add(x.key) !== undefined);
}
