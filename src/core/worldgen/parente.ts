import { z } from "zod";
import type { FormeDeSociete } from "./groupes";
import type { UsagesDeLIntime } from "./intime";
import { VIE_DE_REFERENCE } from "./longevite";
import { CLASSES } from "./societe";
import { VALEURS, type Valeur } from "./valeurs";

/**
 * V4-328 (`specs/societes.md` §4, ADR 0202) — la parenté d'une ville : par qui
 * passe le nom, qui hérite, où vit le couple, ce qu'on fait des enfants et des
 * vieilles gens. Douze axes fermés, **déduits et jamais gardés** (règle 16),
 * comme les usages de l'intime (V4-49), qu'ils précisent sans les refaire.
 *
 * Chaque axe se lit dans une table : **la première ligne vraie l'emporte**, la
 * dernière est toujours vraie. Aucun tirage. Les tables sont des données : une
 * ligne porte son cran, sa condition et le nom de cette condition, qui devient
 * la cause d'une bascule au journal.
 *
 * Module PUR.
 */

/** Les huit axes de la parenté (§4.2). L'ordre est celui des bascules : un seul axe change à la fois, le premier d'abord. */
export const PARENTE = {
  /** Précise l'usage `couple` : seul `several` se divise en trois. */
  unions: ["one", "many_wives", "many_husbands", "group", "free"],
  descent: ["father", "mother", "both"],
  residence: ["his", "hers", "apart", "longhouse"],
  inheritance: ["eldest", "partition", "youngest", "daughter", "undivided", "none"],
  exchange: ["dowry", "bridewealth", "service", "none"],
  authority: ["father", "mothers_kin", "elders", "couple"],
  rearing: ["parents", "mothers_kin", "house", "community"],
  /** Jamais avant l'âge adulte : `early` veut dire « dès la majorité », dix-huit ans au moins (V4-49). */
  union_age: ["early", "settled", "late"],
} as const;

/** Les quatre axes de ce qu'une société fait de chaque âge (§4.6). */
export const AGES_DE_LA_VIE = {
  childhood: ["home", "apprenticed", "schooled"],
  coming_of_age: ["rite", "service", "union", "none"],
  old_age: ["rule", "honoured", "set_aside"],
  care: ["kin", "house", "guild", "temple", "nobody"],
} as const;

export const AXES_DE_PARENTE = { ...PARENTE, ...AGES_DE_LA_VIE } as const;
export type AxeDeParente = keyof typeof AXES_DE_PARENTE;
export type CranDeParente<A extends AxeDeParente = AxeDeParente> = (typeof AXES_DE_PARENTE)[A][number];
export type Parente = { [A in AxeDeParente]: CranDeParente<A> };
export const CLES_DE_PARENTE = Object.keys(AXES_DE_PARENTE) as AxeDeParente[];

/** Le réglage du monde : `simple` (le défaut) est le monde d'avant ce ticket ; `alive` ouvre la parenté. */
export const REGLAGES_DE_PARENTE = ["simple", "alive"] as const;
export type ReglageDeParente = (typeof REGLAGES_DE_PARENTE)[number];

/** Ce que le MJ écrit dans le bloc de la ville : chaque axe posé l'emporte sur l'axe déduit (§4.12). */
export const zParenteEcrite = z
  .object({
    unions: z.enum(PARENTE.unions),
    descent: z.enum(PARENTE.descent),
    residence: z.enum(PARENTE.residence),
    inheritance: z.enum(PARENTE.inheritance),
    exchange: z.enum(PARENTE.exchange),
    authority: z.enum(PARENTE.authority),
    rearing: z.enum(PARENTE.rearing),
    union_age: z.enum(PARENTE.union_age),
    childhood: z.enum(AGES_DE_LA_VIE.childhood),
    coming_of_age: z.enum(AGES_DE_LA_VIE.coming_of_age),
    old_age: z.enum(AGES_DE_LA_VIE.old_age),
    care: z.enum(AGES_DE_LA_VIE.care),
  })
  .partial();
export type ParenteEcrite = z.infer<typeof zParenteEcrite>;

// ——— Ce qu'on lit d'une ville ————————————————————————————————————————————————

/** Les quatre lois de famille (§4.5) : ce qu'elles imposent, une fois tenues une génération. On les réclame et on les conteste comme les autres (`lois.ts`, `demandes.ts`). */
export const LOIS_DE_FAMILLE = {
  one_spouse: { axe: "unions", cran: "one" },
  equal_shares: { axe: "inheritance", cran: "partition" },
  entail: { axe: "inheritance", cran: "eldest" },
  no_bride_price: { axe: "exchange", cran: "none" },
} as const satisfies Record<string, { axe: AxeDeParente; cran: CranDeParente }>;
export type LoiDeFamille = keyof typeof LOIS_DE_FAMILLE;
export const estUneLoiDeFamille = (cle: string): cle is LoiDeFamille => cle in LOIS_DE_FAMILLE;
/** Une loi tenue tant d'années l'emporte sur l'usage (choix maison). */
export const ANS_POUR_L_USAGE = 30;

/** Les terres d'une ville : elles manquent depuis vingt ans, elles suffisent, ou elles abondent (une ville jeune, une frontière). */
export const TERRES_DE_VILLE = ["short", "enough", "ample"] as const;
export type TerreDeVille = (typeof TERRES_DE_VILLE)[number];

const zAnnees = z.number().int().nonnegative();
/** V4-387 — le réglage du monde « un enfant par un rite » ; `none` par défaut. */
export const CRANS_DES_RITES = ["none", "rare", "common"] as const;
export type CranDesRites = (typeof CRANS_DES_RITES)[number];

/**
 * Ce que la page d'une ville ne sait pas trouver seule, copié de l'histoire :
 * des faits, jamais un axe. Un fait absent est le cas ordinaire.
 */
export const zFaitsDeParente = z.object({
  land: z.enum(["short", "ample"]).optional(),
  /** Les hommes sont au loin la moitié de l'année : la mer, les troupeaux, une guerre de dix ans. */
  away: z.literal(true).optional(),
  /** On y a faim depuis cinq ans. */
  hungry: z.literal(true).optional(),
  /** V4-330 : les lois de famille de son État, et depuis combien d'années elles y tiennent. */
  laws: z.object({ one_spouse: zAnnees, equal_shares: zAnnees, entail: zAnnees, no_bride_price: zAnnees }).partial().optional(),
  /** V4-332 : la part des possédants lue sur le travail (§5.4), en centièmes ; absente d'un monde où le travail est resté simple. */
  owners: z.number().int().min(0).max(100).optional(),
  /** V4-387 : le réglage du monde « un enfant par un rite » ; absent : aucun. */
  rites: z.enum(["rare", "common"]).optional(),
});
export type FaitsDeParente = z.infer<typeof zFaitsDeParente>;

export interface VilleDeParente {
  /** L'usage `couple` de V4-49. */
  couple: UsagesDeLIntime["couple"];
  /** Les vingt-huit valeurs, dans l'ordre de `VALEURS` ; `null` pèse zéro. */
  valeurs: readonly (number | null)[];
  forme: FormeDeSociete;
  population: number;
  pauvre: boolean;
  /** Les parts des cinq classes ; `null` : on n'en sait rien, la ville est ordinaire. */
  classes: readonly number[] | null;
  terre: TerreDeVille;
  hommesAuLoin: boolean;
  affamee: boolean;
  armeeDeMetier: boolean;
  ecole: boolean;
  guildes: boolean;
  temple: boolean;
  /** L'espérance de vie de l'espèce la plus nombreuse. */
  vie?: number;
  /** Les lois de famille en vigueur, et depuis combien d'années. */
  lois?: Partial<Record<LoiDeFamille, number>>;
  /** V4-332 : la part des possédants lue sur le travail (§5.4), là où le monde le lit ; sinon, celle des classes. */
  possedants?: number;
}

/** Ce que possède une personne de chaque classe, dans l'ordre de `CLASSES` : les bourses de `groupesDe`. */
const BOURSES = [0.8, 0.3, 0.55, 0.4, 0.05] as const;
const CLASSES_ORDINAIRES = [0.07, 0.83, 0.025, 0.02, 0.055] as const;

/**
 * La part de la richesse que tient « qui possède » (0 à 1), d'après les
 * classes : la mesure d'un monde où le travail est resté simple. Là où il se
 * lit, V4-332 (`travail.ts`, §5.4) la donne d'après les secteurs, dans
 * `VilleDeParente.possedants`.
 */
export function partDesPossedants(classes: readonly number[] | null): number {
  const parts = classes ?? CLASSES_ORDINAIRES;
  const total = CLASSES.reduce((n, _, k) => n + parts[k]! * BOURSES[k]!, 0);
  return total > 0 ? (parts[0]! * BOURSES[0]) / total : 0;
}

// ——— Les conditions —————————————————————————————————————————————————————————

/**
 * « Haute » : au-dessus ; « basse » : au-dessous de l'opposé. La spec dit trois
 * dixièmes, et c'est ce que la page d'une ville garde d'une valeur : au quart,
 * l'histoire (qui a toutes les décimales) et la page disent la même chose.
 */
export const SEUIL_DE_VALEUR = 0.25;
/** Lu des millions de fois par histoire : le rang de chaque valeur, calculé une fois. */
const RANG = Object.fromEntries(VALEURS.map((v, a) => [v, a])) as Record<Valeur, number>;
const GRANDE_VILLE = 10_000;
const TIERS = 1 / 3;
/** Au-delà, une vie est si longue que rien ne presse. */
const VIE_LONGUE = 150;

interface Lecture {
  v: VilleDeParente;
  haute(cle: Valeur): boolean;
  basse(cle: Valeur): boolean;
  /** Les axes déjà déduits : chaque table n'en lit que de plus anciens qu'elle dans `ORDRE_DE_LECTURE`. */
  p: Partial<Parente>;
}

/**
 * Tout ce qui peut décider d'un axe. Ce qu'on en dit au journal, quand une
 * condition devient vraie ou cesse de l'être, est dans `src/i18n/parenteFr.ts`.
 */
const enClasses = (f: FormeDeSociete) => f === "orders" || f === "castes" || f === "merchant" || f === "scribal";
const C = <K extends string>(t: Record<K, (l: Lecture) => boolean>) => t;

export const CONDITIONS_DE_PARENTE = C({
  one_bond: ({ v }) => v.couple === "one",
  free_bonds: ({ v }) => v.couple === "free",
  land_kept_whole: ({ v, haute, p }) => v.terre === "short" && haute("kinship") && p.inheritance !== "partition",
  rank_or_riches: ({ v, haute }) => haute("rank") || (v.possedants ?? partDesPossedants(v.classes)) > TIERS,
  equals_who_share: ({ haute, basse }) => haute("mutual_aid") && basse("rank"),
  force_rules: ({ v, haute }) => haute("warlike") || v.forme === "slave" || v.forme === "castes" || v.armeeDeMetier,
  men_away: ({ v }) => v.hommesAuLoin,
  person_first: ({ v, basse }) => basse("kinship") || v.forme === "merchant" || v.forme === "scribal",
  one_roof: ({ v, haute, p }) => p.inheritance === "undivided" || (v.forme === "lineages" && haute("kinship")),
  own_roof: ({ v, basse }) => basse("kinship") || v.forme === "merchant" || v.population > GRANDE_VILLE,
  through_mothers: ({ p }) => p.descent === "mother",
  held_in_common: ({ v }) => v.forme === "bands" || v.forme === "temple",
  house_owns: ({ v, haute }) => haute("kinship") && (v.terre === "short" || v.forme === "lineages"),
  daughters_house: ({ basse, p }) => p.descent === "mother" && !basse("kinship"),
  estate_to_keep: ({ v, haute }) => haute("rank") || v.terre === "short",
  land_to_take: ({ v, haute }) => v.terre === "ample" && haute("freedom"),
  unions_of_hearts: ({ haute, basse }) => haute("union_choice") && basse("kinship"),
  wives_sought: ({ p }) => p.unions === "many_wives",
  share_in_advance: ({ v, p }) => (p.inheritance === "eldest" || p.inheritance === "partition") && enClasses(v.forme),
  labour_for_silver: ({ v }) => v.pauvre || v.forme === "bands",
  elders_first: ({ haute, p }) => haute("ancestors") || p.residence === "longhouse",
  freer_couple: ({ haute, basse }) => haute("freedom") || basse("kinship"),
  raised_by_all: ({ v, haute, p }) => haute("mutual_aid") && (v.forme === "bands" || p.unions === "group"),
  great_house: ({ p }) => p.residence === "longhouse",
  mothers_roof: ({ p }) => p.descent === "mother" && p.residence !== "his",
  long_lives: ({ v }) => (v.vie ?? VIE_DE_REFERENCE) > VIE_LONGUE,
  price_to_gather: ({ v, p }) => p.exchange === "bridewealth" && (p.unions === "many_wives" || v.pauvre),
  place_to_earn: ({ v, p }) => v.forme === "merchant" || v.forme === "orders" || p.inheritance === "eldest",
  taught: ({ v, haute }) => haute("knowledge") && v.ecole,
  trades_first: ({ v, haute }) => haute("craft") || haute("commerce") || v.guildes,
  years_of_arms: ({ v, haute }) => haute("warlike") || v.armeeDeMetier,
  the_dead_and_the_gods: ({ haute }) => haute("ancestors") || haute("piety") || haute("kinship"),
  grown_when_wed: ({ haute, p }) => p.union_age === "early" && haute("kinship"),
  elders_rule: ({ p }) => p.authority === "elders",
  old_in_the_way: ({ v, haute, basse }) => (haute("novelty") && basse("ancestors")) || v.affamee,
  temple_doors: ({ v, haute }) => haute("piety") && v.temple,
  guild_purse: ({ v }) => v.forme === "merchant",
  kin_answer: ({ basse }) => !basse("kinship"),
  always: () => true,
});
export type ConditionDeParente = keyof typeof CONDITIONS_DE_PARENTE;

// ——— Les tables —————————————————————————————————————————————————————————————

type Ligne<A extends AxeDeParente> = readonly [ConditionDeParente, CranDeParente<A>];

/** Les douze tables du §4.3 et du §4.6 : la première ligne vraie l'emporte, `always` ferme chacune. */
export const TABLES_DE_PARENTE: { readonly [A in AxeDeParente]: readonly Ligne<A>[] } = {
  unions: [
    ["one_bond", "one"],
    ["free_bonds", "free"],
    ["land_kept_whole", "many_husbands"],
    ["rank_or_riches", "many_wives"],
    ["equals_who_share", "group"],
    ["always", "many_wives"],
  ],
  descent: [
    ["force_rules", "father"],
    ["men_away", "mother"],
    ["person_first", "both"],
    ["always", "father"],
  ],
  residence: [
    ["one_roof", "longhouse"],
    ["own_roof", "apart"],
    ["through_mothers", "hers"],
    ["always", "his"],
  ],
  inheritance: [
    ["held_in_common", "none"],
    ["house_owns", "undivided"],
    ["daughters_house", "daughter"],
    ["estate_to_keep", "eldest"],
    ["land_to_take", "youngest"],
    ["always", "partition"],
  ],
  exchange: [
    ["unions_of_hearts", "none"],
    ["wives_sought", "bridewealth"],
    ["share_in_advance", "dowry"],
    ["labour_for_silver", "service"],
    ["always", "bridewealth"],
  ],
  authority: [
    ["elders_first", "elders"],
    ["through_mothers", "mothers_kin"],
    ["freer_couple", "couple"],
    ["always", "father"],
  ],
  rearing: [
    ["raised_by_all", "community"],
    ["great_house", "house"],
    ["mothers_roof", "mothers_kin"],
    ["always", "parents"],
  ],
  union_age: [
    ["long_lives", "late"],
    ["price_to_gather", "late"],
    ["place_to_earn", "settled"],
    ["always", "early"],
  ],
  childhood: [
    ["taught", "schooled"],
    ["trades_first", "apprenticed"],
    ["always", "home"],
  ],
  coming_of_age: [
    ["years_of_arms", "service"],
    ["the_dead_and_the_gods", "rite"],
    ["grown_when_wed", "union"],
    ["always", "none"],
  ],
  old_age: [
    ["elders_rule", "rule"],
    ["old_in_the_way", "set_aside"],
    ["always", "honoured"],
  ],
  care: [
    ["great_house", "house"],
    ["temple_doors", "temple"],
    ["guild_purse", "guild"],
    ["kin_answer", "kin"],
    ["always", "nobody"],
  ],
};

/** L'ordre où les tables se lisent : chacune ne regarde que les axes d'avant elle. */
const ORDRE_DE_LECTURE: readonly AxeDeParente[] = ["descent", "inheritance", "unions", "residence", "exchange", "authority", "rearing", "union_age", "childhood", "coming_of_age", "old_age", "care"];

/** Pourquoi un axe vaut ce qu'il vaut : la ligne de sa table (son rang), ou la loi tenue une génération. */
export type RaisonDeParente = { ligne: number } | { loi: LoiDeFamille };
export interface ParenteDeduite {
  parente: Parente;
  raisons: Record<AxeDeParente, RaisonDeParente>;
}

/** La parenté d'une ville avec la raison de chaque axe. */
export function deduireLaParente(v: VilleDeParente): ParenteDeduite {
  const val = (cle: Valeur) => v.valeurs[RANG[cle]] ?? 0;
  const p: Partial<Record<AxeDeParente, CranDeParente>> = {};
  const raisons: Partial<Record<AxeDeParente, RaisonDeParente>> = {};
  const lecture: Lecture = { v, haute: (c) => val(c) > SEUIL_DE_VALEUR, basse: (c) => val(c) < -SEUIL_DE_VALEUR, p: p as Partial<Parente> };
  const lois = v.lois === undefined ? [] : (Object.keys(v.lois) as LoiDeFamille[]).filter((l) => v.lois![l]! >= ANS_POUR_L_USAGE).sort((a, b) => v.lois![b]! - v.lois![a]! || (a < b ? -1 : 1));
  for (const axe of ORDRE_DE_LECTURE) {
    const loi = lois.find((l) => LOIS_DE_FAMILLE[l].axe === axe);
    if (loi) {
      p[axe] = LOIS_DE_FAMILLE[loi].cran;
      raisons[axe] = { loi };
      continue;
    }
    const table: readonly (readonly [ConditionDeParente, CranDeParente])[] = TABLES_DE_PARENTE[axe];
    const ligne = table.findIndex(([condition]) => CONDITIONS_DE_PARENTE[condition](lecture));
    p[axe] = table[ligne]![1];
    raisons[axe] = { ligne };
  }
  return { parente: p as Parente, raisons: raisons as Record<AxeDeParente, RaisonDeParente> };
}

/** La parenté d'une ville : ses douze axes, ceux que le MJ a écrits l'emportant sur ceux qu'on déduit. */
export const parenteDeLaVille = (v: VilleDeParente, ecrite?: ParenteEcrite): Parente => ({ ...deduireLaParente(v).parente, ...ecrite });

// ——— Qui y a droit en pratique ———————————————————————————————————————————————

/** Jamais plus d'un foyer sur cinq : il y a autant de femmes que d'hommes. */
export const FOYERS_A_PLUSIEURS_MAX = 0.2;
/** Un foyer à plusieurs compte de deux à quatre conjoints : la plupart en ont deux. */
const CONJOINTS_EN_PLUS = 1;

/**
 * La part des foyers qui tiennent plusieurs unions, là où la ville les admet :
 * les maisons qui possèdent. Là où les frères s'unissent ensemble ou là où l'on
 * partage tout, ce sont les maisons à terre ou à table commune, au plus aussi.
 */
export function partDesFoyersAPlusieurs(v: Pick<VilleDeParente, "classes">, parente: Pick<Parente, "unions">): number {
  if (parente.unions === "many_wives") return Math.min(FOYERS_A_PLUSIEURS_MAX, (v.classes ?? CLASSES_ORDINAIRES)[0]!);
  return parente.unions === "many_husbands" || parente.unions === "group" ? FOYERS_A_PLUSIEURS_MAX : 0;
}

/** Celles et ceux que ces foyers laissent sans conjoint : la part des hommes, ou celle des femmes (0 à 1). */
export function partSansConjoint(v: Pick<VilleDeParente, "classes">, parente: Pick<Parente, "unions">): { hommes: number; femmes: number } {
  const enPlus = CONJOINTS_EN_PLUS * partDesFoyersAPlusieurs(v, parente);
  const part = Math.min(FOYERS_A_PLUSIEURS_MAX, enPlus / (1 + enPlus));
  return { hommes: parente.unions === "many_wives" ? part : 0, femmes: parente.unions === "many_husbands" ? part : 0 };
}

/**
 * Ce que la parenté fait au nombre d'enfants (§4.7), jamais plus d'un dixième
 * dans un sens ou dans l'autre. Chiffres : choix maison. Là où des frères
 * partagent une épouse, c'est le nombre d'unions qui borne les naissances, pas
 * leur âge : un dixième de moins, qu'on s'unisse tôt ou tard (V4-330).
 */
export function naissancesDe(parente: Pick<Parente, "unions" | "union_age">): number {
  if (parente.unions === "many_husbands") return 0.9;
  return parente.union_age === "late" ? 0.92 : parente.union_age === "early" ? 1.05 : 1;
}

/**
 * V4-330 (§4.5) — les lois de famille que l'usage de la ville contredit encore :
 * l'écart. Les secondes unions y restent, sans droits ; le partage s'y fait en
 * cachette. Tenue une génération, une loi devient l'usage et l'écart se ferme.
 */
export function loisQueLUsageContredit(lois: VilleDeParente["lois"], parente: Pick<Parente, "unions" | "inheritance" | "exchange">): LoiDeFamille[] {
  if (lois === undefined) return [];
  return (Object.keys(LOIS_DE_FAMILLE) as LoiDeFamille[]).filter((l) => {
    if (lois[l] === undefined) return false;
    const { axe, cran } = LOIS_DE_FAMILLE[l];
    // Des unions qu'aucun droit ne range n'ont rien à opposer à une loi sur le nombre d'épouses.
    return parente[axe] !== cran && !(l === "one_spouse" && parente.unions === "free");
  });
}

/** Celles et ceux qu'un seul héritier laisse sans part (choix maison) : le vivier des compagnies, du temple et des départs. */
const CADETS_SANS_PART = 0.15;
export const SANS_ATTACHES_MAX = 0.3;

/** La part des adultes que rien ne retient : les hommes sans épouse d'une ville à plusieurs épouses, les cadet·tes d'une ville d'aînesse ou sous la loi du domaine indivisible (0 à 0,3). */
export function partSansAttaches(v: Pick<VilleDeParente, "classes" | "lois">, parente: Pick<Parente, "unions" | "inheritance">): number {
  const cadets = parente.inheritance === "eldest" || v.lois?.entail !== undefined ? CADETS_SANS_PART : 0;
  return Math.min(SANS_ATTACHES_MAX, partSansConjoint(v, parente).hommes + cadets);
}

const PART_PERDUE_PAR_GENERATION = 0.1;
export const MORCELE_MAX = 0.5;

/**
 * Une génération de plus : là où l'on partage une terre qui manque, chaque
 * maison tient un dixième de moins ; ailleurs, les domaines se refont aussi
 * lentement. D'elle-même, une ville sans terre cesse de partager (§4.3) : cela
 * joue le temps qu'elle change d'usage, et tant qu'une loi l'y force.
 */
export function morcelerUneGeneration(avant: number, v: Pick<VilleDeParente, "terre">, parente: Pick<Parente, "inheritance">): number {
  if (parente.inheritance === "partition" && v.terre === "short") return Math.min(MORCELE_MAX, avant + PART_PERDUE_PAR_GENERATION * (1 - avant));
  return Math.max(0, avant - PART_PERDUE_PAR_GENERATION);
}

/**
 * V4-331 — l'ordinaire de partout : ce à quoi on compare une ville pour dire
 * ce qu'elle a de singulier. Le jeu ne sait pas encore de quelle ville vient un
 * personnage ; quand il le saura, c'est sa parenté qu'on passera ici.
 */
export const PARENTE_ORDINAIRE: Parente = {
  unions: "one", descent: "father", residence: "his", inheritance: "partition", exchange: "bridewealth", authority: "father",
  rearing: "parents", union_age: "early", childhood: "home", coming_of_age: "none", old_age: "honoured", care: "kin",
};
/** Les axes où cette ville s'écarte de ce que le personnage tient pour ordinaire, dans l'ordre du §4.2. */
export const axesSinguliers = (p: Parente, origine: Parente = PARENTE_ORDINAIRE): AxeDeParente[] => CLES_DE_PARENTE.filter((a) => p[a] !== origine[a]);

/** Ce que le personnage sait d'une parenté étrangère : une facette par axe, comme les usages (`facetteDeLUsage`). */
const PREFIXE_DE_PARENTE = "kinship:";
export const facetteDeParente = (a: AxeDeParente): string => `${PREFIXE_DE_PARENTE}${a}`;
export function axesConnus(facettes: Iterable<string>): AxeDeParente[] {
  const sues = new Set(facettes);
  return CLES_DE_PARENTE.filter((a) => sues.has(facetteDeParente(a)));
}

// ——— La bascule —————————————————————————————————————————————————————————————

/** Ce qui a fait basculer un axe : une condition devenue vraie ou tombée, une loi tenue une génération ou levée. */
export type CauseDeBascule = { condition: ConditionDeParente; tombee: boolean } | { loi: LoiDeFamille; tombee: boolean };

/**
 * La cause d'une bascule, lue sur les deux raisons. Les tables se lisent dans
 * l'ordre : une ligne plus haute l'emporte parce que sa condition est devenue
 * vraie ; une ligne plus basse, parce que celle d'avant est tombée.
 */
export function causeDeBascule(axe: AxeDeParente, avant: RaisonDeParente, apres: RaisonDeParente): CauseDeBascule {
  if ("loi" in apres) return { loi: apres.loi, tombee: false };
  if ("loi" in avant) return { loi: avant.loi, tombee: true };
  const tombee = apres.ligne > avant.ligne;
  return { condition: TABLES_DE_PARENTE[axe][tombee ? avant.ligne : apres.ligne]![0], tombee };
}

export interface Bascule {
  axe: AxeDeParente;
  de: CranDeParente;
  a: CranDeParente;
  cause: CauseDeBascule;
}

/**
 * Le premier axe qui change entre deux états d'une ville, dans l'ordre du §4.2 :
 * un seul à la fois, les autres attendent. `mur` : l'axe a-t-il assez attendu ?
 */
export function premiereBascule(avant: ParenteDeduite, apres: ParenteDeduite, mur: (axe: AxeDeParente) => boolean = () => true): Bascule | null {
  const axe = CLES_DE_PARENTE.find((a) => avant.parente[a] !== apres.parente[a] && mur(a));
  return axe ? { axe, de: avant.parente[axe], a: apres.parente[axe], cause: causeDeBascule(axe, avant.raisons[axe], apres.raisons[axe]) } : null;
}
