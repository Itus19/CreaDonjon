import type { SeededRng } from "../dice/rng";
import { AISANCES, type Aisance } from "../worldgen/condition";
import type { Cran } from "../worldgen/coutumes";
import type { UsagesDeLIntime } from "../worldgen/intime";
import type { FaconDeNaitre } from "../worldgen/longevite";
import type { CranDesRites, Parente } from "../worldgen/parente";

/**
 * V4-387 (`specs/societes.md` §4.6 bis) — les enfants d'un foyer : combien il
 * en vit selon sa richesse et l'état de la ville, combien sont morts jeunes, et
 * par quelle voie ils sont venus quand un couple n'en peut pas avoir seul.
 *
 * Rien n'est gardé (règle 16) : tout se tire avec le foyer, à graine fixe. Les
 * nombres sont des choix maison ; ce qui a une source le dit. Module PUR.
 */

// ——— Combien ————————————————————————————————————————————————————————————————

/**
 * Ce que la richesse du foyer fait au nombre de ses enfants **vivants**. Avant
 * la baisse des naissances, les maisons aisées en gardent plus ; là où l'on
 * s'instruit et où l'on soigne, le lien se retourne (sens : Skirbekk 2008 ;
 * les valeurs sont un choix maison).
 */
const PAR_RICHESSE = { ordinaire: [0.85, 1, 1.2], instruite: [1.1, 1, 0.85] } as const;
const RANG_DE_RICHESSE: Readonly<Record<Aisance, 0 | 1 | 2>> = { destitute: 0, poor: 0, enough: 1, comfortable: 2, wealthy: 2 };
export const facteurDeRichesse = (instruite: boolean, aisance: Aisance): number => PAR_RICHESSE[instruite ? "instruite" : "ordinaire"][RANG_DE_RICHESSE[aisance]];

/**
 * Ce que l'usage des remèdes fait au nombre d'enfants : là où ils sont admis,
 * on en a un peu moins ; là où ils ferment les portes, un peu plus (choix
 * maison, dans la borne de ±10 % des autres usages, §4.7).
 */
const PAR_LES_REMEDES: Readonly<Record<Cran, number>> = { due: 0.9, accepted: 0.93, private: 0.95, frowned: 1, shunned: 1.03, punished: 1.05, unthinkable: 1.05 };
export const facteurDesRemedes = (usage: Cran | undefined): number => (usage ? PAR_LES_REMEDES[usage] : 1);

export interface VilleOuLOnNait {
  /** On y a faim, ou la ville est pauvre. */
  misere: boolean;
  /** Une épidémie de cette génération. */
  epidemie: boolean;
  /** Quelqu'un y soigne : une guérisseuse, un temple. */
  soin: boolean;
  /** La magie courante du §8.7. */
  magie: boolean;
}
/** La part des enfants qui meurent avant l'âge adulte (0,05 à 0,5). Choix maison, sous les mesures des sociétés d'avant la médecine (près d'un enfant sur deux) : on soigne mieux dans un monde de magie. */
export function partDesMortsJeunes(v: VilleOuLOnNait): number {
  const part = 0.3 + (v.misere ? 0.1 : 0) + (v.epidemie ? 0.1 : 0) - (v.soin ? 0.1 : 0) - (v.magie ? 0.1 : 0);
  return Math.min(0.5, Math.max(0.05, Math.round(part * 100) / 100));
}
/** On en perd davantage chez les pauvres, moins chez les riches. */
const PERTE_PAR_RICHESSE = [1.25, 1, 0.75] as const;

/** Combien d'enfants un foyer a perdus en bas âge, d'après ceux qui ont vécu : la loi des échecs avant le n-ième succès, bornée à `max`. */
export function mortsJeunesDuFoyer(rng: SeededRng, vivants: number, part: number, aisance: Aisance, max: number): number {
  const p = Math.min(0.6, part * PERTE_PAR_RICHESSE[RANG_DE_RICHESSE[aisance]]);
  let perdus = 0;
  // Un essai de plus que d'enfants : une maison peut n'avoir gardé personne.
  for (let k = 0; k <= vivants; k++) while (perdus < max && rng.nextInt(10_000) < p * 10_000) perdus++;
  return perdus;
}

// ——— Par quelle voie ————————————————————————————————————————————————————————

export const VOIES = ["adoption", "carried", "donor", "shared", "rite"] as const;
export type VoieDUnEnfant = (typeof VOIES)[number];
/** Comment s'est faite cette voie : par don ou par contrat, ou de force ; au grand jour ou en secret. */
export type ManiereDeLaVoie = "gift" | "contract" | "bondage" | "open" | "secret";

/** Ce qu'un foyer lit de sa ville pour ses enfants. */
export interface NaissancesDeLaVille {
  instruite: boolean;
  part: number;
  rites: CranDesRites;
  /** Un temple, à qui demander un rite. */
  temple: boolean;
  unions: Parente["unions"];
  enfants: UsagesDeLIntime["children"];
  /** Les unions de même genre s'y célèbrent comme les autres. */
  accueil: UsagesDeLIntime["acceptance"];
  /** Les valeurs `kinship` et `commerce`, de −1 à 1. */
  lignage: number;
  commerce: number;
  /** Des gens y sont tenus : on peut contraindre une femme à porter. */
  servitude: boolean;
  facon?: FaconDeNaitre;
  /** Ce qu'on y pense de limiter les naissances, et de confier un enfant ; absents d'un monde sans valeurs nouvelles. */
  remedes?: Cran;
  confier?: Cran;
}

export interface FoyerSansEnfantASoi {
  /** Deux hommes, deux femmes, un couple qui ne peut pas, ou une personne seule. */
  qui: "men" | "women" | "couple" | "alone";
  /** Une personne seule : une femme peut porter elle-même. */
  femme?: boolean;
  aisance: Aisance;
}

export interface VoieChoisie {
  voie: VoieDUnEnfant;
  maniere?: ManiereDeLaVoie;
  /** La ville tient cet enfant pour celui de la maison ; sinon, il a le rang d'un enfant né hors union. */
  reconnue: boolean;
}

const aise = (a: Aisance) => AISANCES.indexOf(a) >= AISANCES.indexOf("comfortable");
const HAUTE = 0.25;

/**
 * Les voies ouvertes à ce foyer et leur poids. Toutes sont possibles partout ;
 * la ville dit lesquelles on y prend, et comment on les regarde.
 */
export function voiesOuvertes(f: FoyerSansEnfantASoi, v: NaissancesDeLaVille): (VoieChoisie & { poids: number })[] {
  const memeGenre = f.qui === "men" || f.qui === "women";
  // Un couple que la ville marie, ou un usage qui ne fait pas de différence entre les enfants.
  const reconnue = v.enfants === "equal" || (memeGenre ? v.accueil === "ordinary" : f.qui === "couple");
  const secret = v.enfants !== "equal" && !reconnue;
  const out: (VoieChoisie & { poids: number })[] = [{ voie: "adoption", reconnue: true, poids: (v.lignage > HAUTE ? 3 : v.lignage < -HAUTE ? 6 : 4) + (v.confier === "accepted" ? 2 : 0) }];
  // Porter pour d'autres : là où personne dans la maison ne peut porter.
  if (f.qui === "men" || f.qui === "couple" || (f.qui === "alone" && !f.femme)) {
    out.push({ voie: "carried", maniere: "gift", reconnue, poids: v.lignage > HAUTE ? 3 : 1 });
    if (f.aisance !== "destitute" && f.aisance !== "poor") out.push({ voie: "carried", maniere: "contract", reconnue, poids: v.commerce > HAUTE ? 3 : 0.5 });
    if (v.servitude && aise(f.aisance)) out.push({ voie: "carried", maniere: "bondage", reconnue, poids: 1 });
  }
  if (f.qui === "women" || f.qui === "couple" || (f.qui === "alone" && f.femme)) out.push({ voie: "donor", maniere: secret || f.qui === "couple" ? "secret" : "open", reconnue, poids: f.qui === "couple" ? 1.5 : 4 });
  if (f.qui !== "alone") out.push({ voie: "shared", maniere: "open", reconnue: reconnue || v.unions === "group" || v.unions === "free", poids: v.unions === "group" || v.unions === "free" ? 4 : 0.5 });
  if (v.rites === "common") out.push({ voie: "rite", maniere: "open", reconnue: true, poids: 6 });
  else if (v.rites === "rare" && aise(f.aisance) && v.temple) out.push({ voie: "rite", maniere: "open", reconnue: true, poids: 1 });
  return out;
}

/** La voie que ce foyer a prise. */
export function voieDuFoyer(rng: SeededRng, f: FoyerSansEnfantASoi, v: NaissancesDeLaVille): VoieChoisie {
  const ouvertes = voiesOuvertes(f, v);
  let jet = (rng.nextInt(10_000) / 10_000) * ouvertes.reduce((n, o) => n + o.poids, 0);
  const choisie = ouvertes.find((o) => (jet -= o.poids) < 0) ?? ouvertes[0]!;
  return { voie: choisie.voie, ...(choisie.maniere ? { maniere: choisie.maniere } : {}), reconnue: choisie.reconnue };
}

/** La part des couples qui ne peuvent pas avoir d'enfant ensemble (choix maison, de l'ordre de ce qu'on mesure aujourd'hui). */
export const PART_DES_STERILES = 0.08;
/** La part de ceux-là, et des couples de même genre que la ville admet, qui ont voulu et eu un enfant autrement. */
export const PART_QUI_EN_ELEVE: Readonly<Record<UsagesDeLIntime["acceptance"], number>> = { repressed: 0.05, unspoken: 0.1, tolerated: 0.35, ordinary: 0.6 };
/** Les personnes seules qui élèvent un enfant l'ont voulu ainsi une fois sur cinq. */
export const PART_DES_SEULS = 0.2;

// ——— La façon de l'espèce ————————————————————————————————————————————————————

const UN_JUMEAU_SUR = 4;
const PORTEE = 3;
/** Les âges des enfants, tirés comme d'habitude, tels que l'espèce les a : des jumeaux, ou des portées. Le nombre d'enfants ne change pas. */
export function agesSelonLEspece<T extends { age: number }>(enfants: readonly T[], facon: FaconDeNaitre | undefined, rng: SeededRng): T[] {
  if (facon !== "twins" && facon !== "litter") return [...enfants];
  const out = [...enfants].sort((a, b) => b.age - a.age);
  for (let k = 1; k < out.length; k++) {
    const ensemble = facon === "litter" ? k % PORTEE !== 0 : out[k - 1]!.age !== out[k - 2]?.age && rng.nextInt(UN_JUMEAU_SUR) === 0;
    if (ensemble) out[k] = { ...out[k]!, age: out[k - 1]!.age };
  }
  return out;
}
/** Les semaines d'une saison des naissances : le printemps, treize semaines à partir de la dixième (choix maison). */
export const semaineDeSaison = (semaine: number): number => 10 + (semaine % 13);
