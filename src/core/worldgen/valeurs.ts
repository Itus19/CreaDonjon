import { z } from "zod";
import { INTIMATE_AXES, type IntimateAxis, type Intimates } from "./intime";
import { MORES_AXES, type Mores, type MoresAxis } from "./moeurs";

/**
 * V4-270 (`specs/societes.md` §1.2, ADR 0199) — les valeurs d'une société :
 * une seule liste de vingt-huit axes, de −1 à 1. Les dix premiers sont les six
 * mœurs (V4-35) et les quatre axes de l'intime (V4-49), à leur rang ; les
 * dix-huit suivants sont nouveaux. L'ordre est celui des données gardées : on
 * ajoute à la fin, on ne retire jamais.
 *
 * Les trois tableaux restent gardés à part (`mores`, `intimates`, `values`) ;
 * `valeursDe` est la seule fonction qui les lise ensemble.
 *
 * Module PUR.
 */
export const NOUVELLES_VALEURS = [
  /** Le corps couvert (−) ou montré (+). */
  "modesty",
  /** L'arrangement et la coutume (−) ou la loi écrite, la même pour tout le monde (+). */
  "law",
  /** L'intérêt d'abord (−) ou la parole donnée (+). */
  "oath",
  /** La personne avant la maison (−) ou la maison avant la personne (+). */
  "kinship",
  /** La ruse admirée (−) ou la franchise exigée (+). */
  "candour",
  /** Sans façons (−) ou la retenue et les formes (+). */
  "decorum",
  /** L'austérité (−) ou la réjouissance (+). */
  "merriment",
  /** Le loisir (−) ou le labeur (+). */
  "labour",
  /** L'utile sans plus (−) ou le bel ouvrage et l'art (+). */
  "craft",
  /** Le négoce méprisé (−) ou honoré (+). */
  "commerce",
  /** La terre à dompter (−) ou à ménager (+). */
  "nature",
  /** Le savoir suspect (−) ou recherché (+). */
  "knowledge",
  /** L'égalité (−) ou le rang et la gloire (+). */
  "rank",
  /** La parole brève (−) ou la belle parole (+). */
  "eloquence",
  /** Se préserver (−) ou se donner pour les siens (+). */
  "sacrifice",
  /** Les morts sont partis (−) ou présents (+). */
  "ancestors",
  /** Rien n'est impur (−) ou le pur et l'impur règlent la vie (+). */
  "purity",
  /** La querelle fait partie de la vie (−) ou la concorde avant tout (+). */
  "concord",
] as const;
export type NouvelleValeur = (typeof NOUVELLES_VALEURS)[number];
export const NB_NOUVELLES_VALEURS = NOUVELLES_VALEURS.length;

export const VALEURS = [...MORES_AXES, ...INTIMATE_AXES, ...NOUVELLES_VALEURS] as const;
export type Valeur = (typeof VALEURS)[number];
export const NB_VALEURS = VALEURS.length;
export const rangDeValeur = (v: Valeur): number => (VALEURS as readonly string[]).indexOf(v);

const zDixieme = z.number().int().min(-10).max(10);
/** Les dix-huit valeurs nouvelles d'une ville, en dixièmes, dans l'ordre de `NOUVELLES_VALEURS`. */
export const zValues = z.array(zDixieme).length(NB_NOUVELLES_VALEURS);
export type Values = z.infer<typeof zValues>;

/**
 * Ce que les dix valeurs d'avant font attendre de chaque valeur nouvelle : la
 * piété tire la pureté, le plaisir la pudeur, l'ouverture le négoce. Un
 * penchant, jamais une règle : une ville pieuse et nue existe. Sert au
 * rattrapage d'un monde plus ancien (40 %) et à l'attrait lent de la dérive.
 */
export const PENCHANT_DES_VALEURS: Record<NouvelleValeur, Partial<Record<MoresAxis | IntimateAxis, number>>> = {
  modesty: { pleasure: 0.5, piety: -0.4, freedom: 0.2 },
  law: { mutual_aid: 0.2, novelty: 0.2, warlike: -0.3 },
  oath: { novelty: -0.3, piety: 0.3 },
  kinship: { novelty: -0.4, mutual_aid: 0.3, freedom: -0.2 },
  candour: { piety: 0.3, warlike: 0.2 },
  decorum: { novelty: -0.4, freedom: -0.3, pleasure: -0.3 },
  merriment: { pleasure: 0.5, piety: -0.2, mutual_aid: 0.2 },
  labour: { pleasure: -0.3, piety: 0.2, mutual_aid: 0.2 },
  craft: { novelty: 0.3, openness: 0.2 },
  commerce: { openness: 0.5, warlike: -0.3 },
  nature: { novelty: -0.3, piety: 0.2 },
  knowledge: { novelty: 0.5, piety: -0.3, openness: 0.2 },
  rank: { freedom: -0.5, warlike: 0.3, mutual_aid: -0.3 },
  eloquence: { freedom: 0.3, openness: 0.2 },
  sacrifice: { mutual_aid: 0.5, warlike: 0.2 },
  ancestors: { novelty: -0.5, piety: 0.4 },
  purity: { piety: 0.6, pleasure: -0.2, openness: -0.2 },
  concord: { warlike: -0.6, mutual_aid: 0.3 },
};

/** Ce qu'une ville garde de ses valeurs (bloc Ville, `history_present`). */
export interface ValeursGardees {
  mores?: Mores;
  intimates?: Intimates;
  values?: Values;
}

/**
 * Les vingt-huit valeurs d'une ville (−1 à 1), dans l'ordre de `VALEURS` ;
 * `null` pour celles que la ville ne porte pas (un monde plus ancien) : jamais
 * un zéro inventé.
 */
export function valeursDe(ville: ValeursGardees | null | undefined): (number | null)[] {
  const lire = (t: readonly number[] | undefined, n: number) => Array.from({ length: n }, (_, a) => (t ? t[a]! / 10 : null));
  return [...lire(ville?.mores, MORES_AXES.length), ...lire(ville?.intimates, INTIMATE_AXES.length), ...lire(ville?.values, NB_NOUVELLES_VALEURS)];
}

/** Une valeur d'une ville, `null` si elle ne la porte pas. */
export function valeurDe(ville: ValeursGardees | null | undefined, cle: Valeur): number | null {
  return valeursDe(ville)[rangDeValeur(cle)]!;
}
