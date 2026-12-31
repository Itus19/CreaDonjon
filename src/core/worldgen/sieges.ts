import { z } from "zod";
import { SeededRng } from "../dice/rng";
import { tirerPondere } from "./culture/tirage";
import { MORES_AXES } from "./moeurs";
import { deriveSeed } from "./seed";

/**
 * V4-362 (`specs/histoire-du-monde.md` §33) — les personnes qui pèsent : qui
 * tient un siège, et ce qu'elle porte. Une personne est un siège, une graine
 * et un rang : la même graine redonne la même personne. Un service, pas une
 * couche : rien ici ne tire dans la simulation. Module PUR.
 */

/** Le réglage de monde `personnes` : `effacees`, l'histoire d'avant ; `mobiles`, un caractère, une vie et des raisons aux figures, sans changer l'histoire ; `decident` (V4-268), et l'histoire penche selon qui la décide ; `vivent` (V4-364), et près du personnage les personnes en place décident pour de bon, une fois la partie commencée. */
export const CRANS_DE_PERSONNES = ["effacees", "mobiles", "decident", "vivent"] as const;
export type CranDePersonnes = (typeof CRANS_DE_PERSONNES)[number];
/** Les figures de ce monde ont un caractère et des raisons. */
export const ontDesMobiles = (cran: CranDePersonnes | undefined): boolean => cran === "mobiles" || personnesDecident(cran);
/** Le passé de ce monde penche selon qui le décide. */
export const personnesDecident = (cran: CranDePersonnes | undefined): boolean => cran === "decident" || cran === "vivent";

/** L'ordre est celui des données gardées : on ajoute à la fin. */
export const SIEGES = ["throne", "heir", "band", "faith", "house", "institution", "body", "command"] as const;
export type GenreDeSiege = (typeof SIEGES)[number];

/** Une génération de titulaires, pour les sièges que rien d'autre ne date. */
export const GENERATION_DU_COMMANDEMENT = 10;

export const AMBITIONS = ["keep", "expand", "enrich", "avenge", "convert"] as const;
export type Ambition = (typeof AMBITIONS)[number];

/** Les quatre pôles d'une personne, de −1 (le premier mot) à 1 (le second), dans l'ordre des données gardées. */
export const POLES_DE_SIEGE = ["peace_force", "order_freedom", "wealth_honor", "individual_collective"] as const;
export type PoleDeSiege = (typeof POLES_DE_SIEGE)[number];

/** Comment on a pris le siège. */
export const ACCES = ["founding", "succession", "usurpation", "election"] as const;
export type Acces = (typeof ACCES)[number];

/** Une défaite pèse tant d'années sur qui gouverne après elle. */
export const MEMOIRE_D_UNE_DEFAITE = 30;
/** L'écart d'une personne aux mœurs de sa ville. */
const ECART_AUX_MOEURS = 0.3;

const borne = (x: number): number => Math.max(-1, Math.min(1, x));
const enDixieme = (x: number): number => Math.round(borne(x) * 10) || 0;

/** Ce qui l'écarte des mœurs de sa ville, par pôle, de −1 à 1 : un tirage uniforme et symétrique, jamais écrêté. */
export function ecartsDe(graine: number): number[] {
  const rng = new SeededRng(deriveSeed(graine, "poles"));
  return POLES_DE_SIEGE.map(() => (rng.nextInt(2_001) - 1_000) / 1_000);
}

/**
 * Les pôles d'une personne, en dixièmes : tirés autour des mœurs de sa ville
 * (`mores`, de −1 à 1) au jour où elle prend son siège, à ± 0,3. Le tirage est
 * symétrique : sur beaucoup de gens, la moyenne reste celle de la ville.
 */
export function polesDe(graine: number, mores: readonly number[]): number[] {
  const m = (axe: (typeof MORES_AXES)[number]) => mores[MORES_AXES.indexOf(axe)] ?? 0;
  const centre: Record<PoleDeSiege, number> = { peace_force: m("warlike"), order_freedom: m("freedom"), wealth_honor: 0.5 * m("piety"), individual_collective: m("mutual_aid") };
  const ecarts = ecartsDe(graine);
  return POLES_DE_SIEGE.map((p, k) => enDixieme(centre[p] + ecarts[k]! * ECART_AUX_MOEURS));
}

/** Le poids de chaque ambition, d'après ses pôles (en dixièmes) et ce qu'elle trouve en arrivant. */
export function poidsDesAmbitions(genre: GenreDeSiege, poles: readonly number[], defaite: boolean): Record<Ambition, number> {
  const [force = 0, , honneur = 0, siens = 0] = poles.map((x) => x / 10);
  const plus = (x: number) => Math.max(0, x);
  return {
    keep: 1 + 2 * plus(-force) + plus(siens),
    expand: genre === "faith" ? 0.3 : 0.6 + 3 * plus(force),
    enrich: 0.6 + 3 * plus(-honneur) + (genre === "band" ? 2 : 0),
    avenge: defaite ? 3 + 2 * plus(honneur) + 2 * plus(force) : 0,
    convert: genre === "faith" ? 4 : genre === "band" ? 0 : 0.2 + plus(honneur),
  };
}

/** Ce qu'elle veut. */
export const ambitionDe = (graine: number, genre: GenreDeSiege, poles: readonly number[], defaite: boolean): Ambition => tirerPondere(graine, "ambition", poidsDesAmbitions(genre, poles, defaite));

export const graineDuSiege = (graineDuMonde: number, genre: GenreDeSiege, id: string, rang: number): number => deriveSeed(graineDuMonde, "siege", genre, id, rang);

/** V4-268 — qui a décidé un fait du journal : le siège, le rang, son caractère ce jour-là, et ses raisons, la plus lourde d'abord. */
export interface Decideur {
  genre: GenreDeSiege;
  id: string;
  rang: number;
  poles: number[];
  /** L'année de la défaite que son camp n'a pas digérée ; `null` sinon. */
  defaite: number | null;
  raisons: Raison[];
  /** V4-364 — la saison où cette personne s'est décidée (0 printemps à 3 hiver), et ce qui a fondé sa décision au journal ; au présent décidé seulement. */
  saison?: number;
  fondement?: string[];
}

export const RAISONS = ["arms", "quiet", "order", "liberty", "gain", "honour", "self", "kin", "hold", "grow", "avenge", "faith"] as const;
export type Raison = (typeof RAISONS)[number];

const zAnnee = z.number().int();
/**
 * Ce que le résumé garde de qui tient un siège : la figure, le siège (son
 * genre, son identifiant, le combientième titulaire), l'année où elle le prend
 * et comment, la défaite qu'elle trouve en arrivant, son union au journal (`[année,
 * État]`), et ses pôles. Les mœurs de sa ville ce jour-là et le journal entier
 * n'existent plus au présent : c'est pourquoi cela se garde. Le reste (son
 * ambition, ses raisons, sa vie) se redéduit.
 */
export const zSiegeTenu = z.tuple([
  z.string().min(1).max(300),
  z.number().int().min(0).max(SIEGES.length - 1),
  z.string().min(1).max(300),
  z.number().int().nonnegative(),
  zAnnee,
  z.number().int().min(0).max(ACCES.length - 1),
  zAnnee.nullable(),
  z.tuple([zAnnee, z.string().min(1).max(200)]).nullable(),
  z.array(z.number().int().min(-10).max(10)).length(POLES_DE_SIEGE.length),
]);
export type SiegeTenuEnResume = z.infer<typeof zSiegeTenu>;

export interface SiegeTenu {
  genre: GenreDeSiege;
  id: string;
  rang: number;
  prise: number;
  acces: Acces;
  /** L'année de la dernière défaite de son camp avant sa prise, si elle est encore dans les mémoires. */
  defaite: number | null;
  union: { annee: number; etat: string } | null;
  poles: number[];
}

export const siegeEnResume = (figureId: string, s: SiegeTenu): SiegeTenuEnResume => [figureId, SIEGES.indexOf(s.genre), s.id, s.rang, s.prise, ACCES.indexOf(s.acces), s.defaite, s.union && [s.union.annee, s.union.etat], s.poles];

export function siegeDuResume([, genre, id, rang, prise, acces, defaite, union, poles]: SiegeTenuEnResume): SiegeTenu {
  return { genre: SIEGES[genre]!, id, rang, prise, acces: ACCES[acces]!, defaite, union: union && { annee: union[0], etat: union[1] }, poles };
}

// ——— Le budget ———————————————————————————————————————————————————————————————

/** Au plus tant de personnes qui pèsent à la fois dans un monde. */
export const SIEGES_MAX = 300;
/** Une bande compte parmi les sièges qu'on garde d'abord dès tant de gens. */
export const BANDE_QUI_PESE = 100;

/** Un siège vivant : `force` départage ceux de même genre (l'effectif d'une bande, la force d'une institution). */
export interface SiegeVivant {
  genre: GenreDeSiege;
  id: string;
  force: number;
}

const ORDRE: readonly GenreDeSiege[] = ["throne", "heir", "body", "faith", "band", "command", "house", "institution"];

/** Ceux qu'on garde quand il y en a trop, dans l'ordre de §33.3 ; les petites bandes passent en dernier. */
export function siegesGardes(vivants: readonly SiegeVivant[], max = SIEGES_MAX): SiegeVivant[] {
  const rang = (s: SiegeVivant) => (s.genre === "band" && s.force < BANDE_QUI_PESE ? ORDRE.length : ORDRE.indexOf(s.genre));
  return [...vivants].sort((a, b) => rang(a) - rang(b) || b.force - a.force || a.id.localeCompare(b.id)).slice(0, max);
}
