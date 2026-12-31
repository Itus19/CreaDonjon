import { z } from "zod";

/**
 * V4-274 (specs/vie-du-monde.md §20, ADR 0211) — ce que la partie garde des
 * vies qui avancent : le départ de chaque fil (la photographie du jour de la
 * rencontre, puis celle de la dernière visite : ce que la personne qui joue a
 * pu voir ne se réécrit plus), ce que le personnage a fait à la personne, et
 * les malheurs que sa ville a connus. Les saisons passées loin d'elle sont
 * recalculées (`filDeVie.ts`). Tout vit dans la scène : « Annuler ce tour » le
 * défait. Léger, pour les schémas ; module PUR.
 */

export const CRANS_DES_VIES = ["figees", "vivantes"] as const;

/** Les gestes du personnage qui pèsent (§20.8), avec leur force de 1 (léger) à 3 (il change une vie). */
export const GESTES_SUR_UNE_VIE = ["given", "robbed", "hurt", "helped", "denounced", "hired", "dismissed", "bereaved"] as const;
export type GesteSurUneVie = (typeof GESTES_SUR_UNE_VIE)[number];

export const MAUX = ["famine", "epidemic", "war", "band"] as const;
export type Mal = (typeof MAUX)[number];

export const EVENEMENTS_DE_VIE = ["wedding", "birth", "bereavement", "illness", "injury", "promotion", "ruin", "departure", "return", "death"] as const;
export type EvenementDeVie = (typeof EVENEMENTS_DE_VIE)[number];

export const SANTES = ["well", "ill", "hurt", "weakened", "dead"] as const;
export type Sante = (typeof SANTES)[number];

/** Une saison, comptée comme le rattrapage : année × 4 + saison. */
const zSaison = z.number().int();
const zCle = z.string().min(1).max(200);

/** Les faits gardés d'une vie : les plus récents. */
export const FAITS_GARDES = 8;

/** Où en est une vie à une saison donnée. */
export const zEtatDeVie = z.object({
  /** De 0 (la misère) à 4 (la richesse). */
  bourse: z.number().int().min(0).max(4),
  dette: z.number().int().min(0).max(2),
  toit: z.enum(["own", "kin", "hall", "rent", "lodger", "inn", "street"]),
  travail: z.enum(["steady", "precarious", "none"]),
  metier: z.string().min(1).max(40).nullable(),
  sante: z.enum(SANTES),
  faim: z.boolean(),
  /** Le cran de la chaîne où elle est descendue, de 0 à 6. */
  cran: z.number().int().min(0).max(6),
  /** Ce qu'elle a déjà tenté depuis que cela va mal. */
  epuisees: z.array(z.string().max(20)).max(12),
  /** Une saison de répit gagnée. */
  repit: z.boolean(),
  /** Un coup dur que rien n'amortit la saison suivante. */
  choc: z.boolean(),
  /** Elle n'est plus en ville, et pourquoi. */
  absente: z.enum(["left", "gang", "married", "sold", "prison"]).nullable(),
  unie: z.boolean(),
  enfants: z.number().int().min(0).max(12),
});
export type EtatDeVie = z.infer<typeof zEtatDeVie>;

export const zVieSuivie = z.object({
  id: zCle,
  nom: z.string().min(1).max(160),
  /** Une personne calculée, connue sans son nom : `nom` porte ce que l'on voit d'elle. */
  sansNom: z.literal(true).optional(),
  /** Le lieu d'une personne sans page (`calc-<graine>`) : sa place n'existe que là. */
  lieu: zCle.optional(),
  /** La page de sa ville. */
  ville: zCle,
  seed: z.number().int().min(0).max(0xffffffff),
  chef: z.literal(true).optional(),
  /** Une bête, quelqu'un qui passe, ou quelqu'un que l'on tient : sa vie n'avance pas (on le sait, on ne relit pas sa fiche). */
  figee: z.literal(true).optional(),
  /** Son âge à la saison du départ, s'il est connu, et ce que vit son espèce. */
  age: z.number().int().min(0).max(20_000).optional(),
  adulte: z.number().int().min(1).max(5_000).optional(),
  vie: z.number().int().min(20).max(20_000).optional(),
  /** Ses pôles et ses convictions utiles, et les pentes que ses lignes rouges ferment ; absent : une personne calculée. */
  psyche: z.object({ poles: z.record(z.string().max(60), z.number()), valeurs: z.record(z.string().max(60), z.number()), jamais: z.array(z.string().max(20)).max(12) }).optional(),
  depuis: zSaison,
  depart: zEtatDeVie,
  /** L'état ordinaire vers lequel elle remonte. */
  ordinaire: z.object({ bourse: z.number().int().min(0).max(4), toit: zEtatDeVie.shape.toit, travail: zEtatDeVie.shape.travail }),
  gestes: z.array(z.tuple([zSaison, z.enum(GESTES_SUR_UNE_VIE), z.number().int().min(1).max(3)])).max(12),
  /** Ce qui lui est arrivé, du plus ancien au plus récent, et si la personne qui joue l'a appris. Cela ne se rejoue plus. */
  faits: z.array(z.object({ saison: zSaison, quoi: z.string().min(1).max(20), cause: z.string().min(1).max(20), dit: z.boolean() })).max(FAITS_GARDES),
  /** Le personnage l'a aidée. */
  aidee: z.literal(true).optional(),
});
export type VieSuivie = z.infer<typeof zVieSuivie>;

/** Quarante par ville (§20.2) ; soixante par partie, et non quatre cents : une vie pèse 600 octets, et la scène se lit et s'écrit à chaque tour (docs/QUOTAS.md). */
export const VIES_PAR_VILLE = 40;
export const VIES_PAR_PARTIE = 60;
export const zViesSuivies = z.object({
  gens: z.array(zVieSuivie).max(VIES_PAR_PARTIE),
  /** Par ville, les malheurs qu'elle a connus depuis la première visite : le genre, la saison où il commence, celle où il finit. */
  maux: z.record(zCle, z.array(z.tuple([z.enum(MAUX), zSaison, zSaison.nullable()])).max(12)),
});
export type ViesSuivies = z.infer<typeof zViesSuivies>;
