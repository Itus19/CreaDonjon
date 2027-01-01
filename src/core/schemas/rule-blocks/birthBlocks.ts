import { z } from "zod";
import { PALIERS_DE_VIE } from "../../rules/servicesSrd";

/**
 * V5-25 (`specs/regles-sans-classes.md` §5) — les deux fiches dont naît une
 * entité sans classe : un don ou une tare, et une origine. Les listes sont des
 * données du ruleset ; ce fichier n'en dit que la forme.
 */

const zCle = z.string().min(1).max(120);
const zCles = z.array(zCle).min(1).max(60);

export const SOURCES_ENSEIGNEES = ["teacher", "book", "alone"] as const;

/**
 * `gift` : un don ou une tare. Il ne donne jamais de niveau : il change la
 * vitesse d'apprentissage ou une règle précise. Ce que le vocabulaire commun
 * sait déjà dire (un avantage, une initiative, un sens) vit dans les blocs
 * `modifiers`, `activation` et `resources` de la même fiche, jamais ici.
 */
export const zGiftBlockData = z
  .object({
    kind: z.enum(["gift", "flaw"]),
    category: zCle.optional(),
    /** Ce qu'un don coûte, ce qu'une tare rend. */
    cost: z.number().int().min(0).max(6),
    /** Il se transmet par le sang. */
    lineage: z.literal(true).optional(),
    /** Il ne s'achète pas : une personne sur tant naît avec. */
    drawn: z.object({ one_in: z.number().int().min(1).max(100_000_000) }).optional(),
    /** Il demande de nommer une famille ou une compétence ; `among` : les familles permises. */
    choose: z.object({ kind: z.enum(["family", "skill"]), among: zCles.optional() }).optional(),
    /** Ce que valent les heures passées. Sans `families`, `skills` ni `chosen` : toutes. */
    learning: z.array(z.object({ families: zCles.optional(), skills: zCles.optional(), chosen: z.literal(true).optional(), factor: z.number().positive().max(5) })).max(10).optional(),
    /** Ce qu'une source rend par heure à cette personne, à la place de l'ordinaire ; `up_to` : jusqu'à quel niveau. */
    sources: z.partialRecord(z.enum(SOURCES_ENSEIGNEES), z.object({ rate: z.number().min(0).max(5), up_to: z.number().int().min(1).max(100).optional() })).optional(),
    /** Une compétence qui ne se joue ni ne s'apprend au-delà de ce niveau. */
    caps: z.array(z.object({ skill: zCle, level: z.number().int().min(0).max(100) })).max(20).optional(),
    /** Les heures de pratique qui comptent dans une journée. */
    day_hours: z.number().int().min(1).max(24).optional(),
    /** Ce que vaut une compétence jamais pratiquée, en part de sa voisine (la moitié à l'ordinaire). */
    missing_share: z.number().min(0).max(1).optional(),
    /** Les points de vie de plus ou de moins par niveau de Vigueur. */
    vigor_hp: z.number().int().min(-5).max(5).optional(),
    /** V5-30 : les points de plus ou de moins par niveau, dans la réserve de qui canalise. */
    channeling_points: z.number().int().min(-5).max(5).optional(),
    /** V5-37 : il laisse canaliser là où le monde réserve la magie à quelques personnes. */
    opens_channeling: z.literal(true).optional(),
    /** V5-34 : ses fautes de foi comptent moitié (`forgiven`), ou aucun dieu ne lui prête rien (`forsaken`). */
    faith: z.enum(["forgiven", "forsaken"]).optional(),
    /** Sa longévité, rapportée à celle de son espèce. */
    lifespan: z.number().positive().max(10).optional(),
    /** V5-28 : ce qu'il change à la vieillesse ; `rust` : une compétence laissée un an sans pratique perd un niveau. */
    aging: z.object({ advantage: z.literal(true).optional(), early: z.literal(true).optional(), rust: z.literal(true).optional() }).strict().optional(),
    /** Les fiches avec lesquelles il ne se prend pas. */
    excludes: zCles.optional(),
  })
  .strict();
export type GiftBlockData = z.infer<typeof zGiftBlockData>;

/** Ce qu'un lieu doit avoir pour qu'on y grandisse ainsi ; chacun se lit sur la page de la ville (`worldgen/terreDeNaissance.ts`). */
export const BESOINS_D_ORIGINE = ["land", "wilds", "mines", "workshops", "trade", "port", "town", "garrison", "nobility", "bondage", "faith", "learning", "magic_school", "outlaws"] as const;
export type BesoinDOrigine = (typeof BESOINS_D_ORIGINE)[number];

const zNiveau = z.number().int().min(1).max(30);
/** Une compétence donnée : nommée, à choisir (dans une famille ou une liste), ou le fond de la énième de la liste. */
export const zCompetenceDOrigine = z.union([
  z.object({ skill: zCle, level: zNiveau }).strict(),
  z.object({ choose: z.object({ families: zCles.optional(), skills: zCles.optional() }).strict().refine((c) => c.families !== undefined || c.skills !== undefined, "Un choix dit parmi quoi."), level: zNiveau }).strict(),
  z.object({ core_of: z.number().int().min(0).max(11), level: zNiveau }).strict(),
]);

/** `origin` : le milieu et le métier de qui élève. */
export const zOriginBlockData = z
  .object({
    milieu: z.enum(["country", "town", "margins", "heights"]),
    /** Les niveaux disent les proportions : l'enfance entière se partage selon ce qu'ils coûtent d'heures. */
    skills: z.array(zCompetenceDOrigine).min(1).max(12),
    literate: z.enum(["no", "sometimes", "yes"]),
    lifestyle: z.enum(PALIERS_DE_VIE).optional(),
    goods: z.array(z.string().min(1).max(200)).max(20).optional(),
    /** Les métiers de la ville qui y mènent, par le début de leur nom (« forgeron »). */
    trades: z.array(z.string().min(2).max(60)).max(60).optional(),
    needs: z.array(z.enum(BESOINS_D_ORIGINE)).max(6).optional(),
    /** Une institution peut élever ainsi ; et qui n'a eu personne. */
    raised_by: z.array(z.enum(["institution", "none"])).max(2).optional(),
  })
  .strict();
export type OriginBlockData = z.infer<typeof zOriginBlockData>;
export type CompetenceDOrigine = z.infer<typeof zCompetenceDOrigine>;
