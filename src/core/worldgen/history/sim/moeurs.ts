import { CLES_D_ECARTS, ECARTS } from "../../courants";
import { INTIMATE_AXES, NB_INTIMES, PENCHANT_DES_MOEURS, type Intimates } from "../../intime";
import { MORES_AXES, NB_AXES as NOMBRE_D_AXES, type Mores, type MoresAxis } from "../../moeurs";
import type { AbstractWorld } from "../../world";
import { graineDeLAnnee, tirage } from "./couches";
import type { WorldSimState } from "./etat";
import { oubliDeLaVille } from "./longevite";
import type { MondeSim } from "./monde";
import { religionPremiere } from "./religions";
import { penchantsDesPeuples, type PenchantDuPeuple } from "../../penchants";
import { NB_NOUVELLES_VALEURS, NOUVELLES_VALEURS, PENCHANT_DES_VALEURS } from "../../valeurs";
import { scandaleEntreVilles } from "./scandales";

/** Copié ici : lu des millions de fois par histoire, une constante du module évite un détour par l'export. */
const NB_AXES = NOMBRE_D_AXES;

/**
 * V4-35 (spec §14) — la couche des mœurs. Par ville, une valeur de −1 à 1 sur
 * chacun des six axes de `worldgen/moeurs.ts`, à plat comme les parts de
 * peuples.
 *
 * - **Au départ**, chaque peuple tire ses mœurs ; V4-272 : le tirage d'une
 *   histoire neuve penche d'après le berceau du peuple et son espèce
 *   (`worldgen/penchants.ts`), d'un tiers au plus. Une ville naît avec les
 *   mœurs de ses peuples, à un écart près.
 * - **La dérive** : chaque région a son courant, chaque ville ses inflexions,
 *   et le temps ramène lentement vers la mesure. Une ville sans voisines ne
 *   suit que sa propre dérive : elle diverge de son peuple.
 * - **La rencontre** : les villes reliées se rapprochent (le commerce ouvert et
 *   la même foi y aident) ; une ville tenue glisse vers la capitale de son
 *   maître ; les migrants apportent leurs mœurs (`accueillirMoeurs`).
 * - **La crainte** : de part et d'autre d'une frontière brouillée, ou dans la
 *   génération qui suit une conquête par un autre peuple, on se raidit au
 *   lieu de se rapprocher : on se ferme et on s'arme. Une frontière en paix
 *   fait l'inverse, plus lentement.
 *
 * La carte ne dit rien des mœurs : la convergence ne les touche pas.
 * Tirages : la graine de la couche (`tirage`). Tout est en tableaux.
 */
export interface MoeursSim {
  /** `NB_AXES` valeurs par ville. */
  villes: number[];
  /** Les mœurs tirées au départ pour chaque peuple (`monde.peupleIds`) : ce dont ses villes descendent. */
  peuples: number[];
  /** V4-49 — les usages de l'intime (`NB_INTIMES` valeurs par ville) ; absents d'un instantané plus ancien. */
  intimes?: number[];
  /** V4-270 — les dix-huit valeurs nouvelles (`NB_NOUVELLES_VALEURS` par ville) ; absentes d'un instantané plus ancien. */
  valeurs?: number[];
  /** V4-270 — celles que chaque peuple a tirées au départ (`monde.peupleIds`). */
  valeursDesPeuples?: number[];
}

export interface TravailMoeurs {
  /** Ce qu'apportent les migrants de l'année, pondéré par leur nombre. */
  arrivees: Float64Array;
  delta: Float64Array;
  /** La proximité de chaque voisine (`monde.voisins`). */
  proximite: readonly (readonly number[])[];
  /** Le courant de l'année de chaque région. */
  courant: Float64Array;
  indiceDe: Map<string, number>;
  /** La religion première de chaque ville au début du pas ; −2 pour une ville qui ne vit pas. */
  foi: Int32Array;
  /** Les mœurs des villes au début du pas. */
  avant: Float64Array;
  /** V4-49 — les mêmes tableaux, pour les axes de l'intime. */
  arriveesIntimes: Float64Array;
  deltaIntime: Float64Array;
  courantIntime: Float64Array;
  avantIntimes: Float64Array;
  /** V4-270 — les mêmes tableaux, pour les valeurs nouvelles. */
  arriveesValeurs: Float64Array;
  deltaValeurs: Float64Array;
  courantValeurs: Float64Array;
  avantValeurs: Float64Array;
}

/** Un peuple tire chaque axe entre −0,8 et 0,8 ; une ville s'écarte de ses peuples de 0,15 au plus au départ. */
const TIRAGE_DU_PEUPLE = 0.8;
const ECART_DE_DEPART = 0.15;
/** Les mœurs changent lentement : la couche passe tous les cinq ans, de cinq ans d'un coup. */
export const PAS_DES_MOEURS = 5;
/** Le temps ramène vers la mesure de 0,1 % par an. */
const RETOUR = 0.001;
/** L'écart type d'un pas : le courant d'une région, et l'inflexion d'une ville (sur un axe tiré au sort). */
const COURANT = 0.028;
const INFLEXION = 0.09;
/** V4-40 — ce que l'isolement complet ajoute à l'inflexion d'une ville. */
const SEUL_AU_MONDE = 0.5;
/** Une ville se rapproche de ses voisines de 0,6 % par an au plus près ; la même foi compte pour moitié en plus. */
const CONTACT = 0.006;
const MEME_FOI = 1.5;
/** Une ville tenue glisse de 0,8 % par an vers la capitale de son maître. */
const TUTELLE = 0.008;
/** La génération qui suit une conquête par un autre peuple se raidit. */
export const RAIDEUR_ANNEES = 30;
/** V4-270 (§1.5) — chaque scandale de la ville conquise devant son vainqueur allonge la crainte de tant d'années, jusqu'à soixante. */
export const RAIDEUR_PAR_SCANDALE = 3;
export const RAIDEUR_MAX = 60;

/** La ville `i`, conquise depuis `ecoule` ans par la capitale `c`, se raidit-elle encore ? */
function encoreRaide(state: WorldSimState, monde: MondeSim, i: number, c: number, ecoule: number, year: number): boolean {
  if (ecoule < RAIDEUR_ANNEES) return true;
  if (ecoule >= RAIDEUR_MAX) return false;
  return ecoule < Math.min(RAIDEUR_MAX, RAIDEUR_ANNEES + RAIDEUR_PAR_SCANDALE * scandaleEntreVilles(state, monde, i, c, year));
}
/** Sous cette relation, deux États voisins se craignent (la guerre vaut −1, la paix récente −0,5). */
const CRAINTE = -0.25;
/** Ce que la crainte fait par an : fermer, armer, et accuser les différences avec celui qu'on craint. */
const FERMETURE = 0.005;
const ARMEMENT = 0.003;
const RAIDISSEMENT = 0.002;
/** V4-52 — ce que les écarts du courant d'une ville poussent par an, à écart plein. */
const PIETE_DU_COURANT = 0.0015;
const PRECHE = CLES_D_ECARTS.map((k) => Object.entries(ECARTS[k].moeurs).map(([axe, force]) => [MORES_AXES.indexOf(axe as MoresAxis), force] as const));
/** Une frontière en paix fait l'inverse, plus lentement : ce que la crainte a fermé et armé se défait. */
const PAIX_AUX_FRONTIERES = 0.4;
/** V4-49 — au départ, la part des mœurs dans les usages de l'intime ; le reste est un tirage du peuple. Ensuite, les mœurs les attirent de 0,2 % par an. */
const PART_DES_MOEURS = 0.4;
const ATTRAIT_DES_MOEURS = 0.002;
/** Vers quoi les mœurs tirent chaque axe de l'intime : `[axe des mœurs, poids]`, à plat pour la boucle. */
const PENCHANTS = INTIMATE_AXES.map((axe) => MORES_AXES.flatMap((m, a) => (PENCHANT_DES_MOEURS[axe][m] === undefined ? [] : [[a, PENCHANT_DES_MOEURS[axe][m]] as const])));
const [AXE_LIBERTE, AXE_OUVERTURE, AXE_FORCE] = [1, 2, 5];
/** V4-270 — les valeurs nouvelles bougent plus lentement : la couche les passe tous les dix ans, dix ans d'un coup (§1.15). */
export const PAS_DES_VALEURS = 10;
/** V4-270 — au rattrapage d'un monde plus ancien, la part de ce que ses mœurs et son intime font attendre ; le reste est un tirage du peuple. */
const PART_ATTENDUE = 0.4;
/** Vers quoi les dix valeurs d'avant tirent chaque valeur nouvelle : `[rang parmi les dix, poids]`, à plat pour la boucle. */
const PENCHANTS_VALEURS = NOUVELLES_VALEURS.map((v) =>
  Object.entries(PENCHANT_DES_VALEURS[v]).map(([axe, poids]) => {
    const m = (MORES_AXES as readonly string[]).indexOf(axe);
    return [m >= 0 ? m : NB_AXES + (INTIMATE_AXES as readonly string[]).indexOf(axe), poids!] as const;
  })
);

const borne = (v: number) => (v < -1 ? -1 : v > 1 ? 1 : v);

/**
 * Les mœurs au départ (ou celles d'un instantané écrit avant V4-35, d'après
 * les peuples du jour). Une ville sans peuple connu suit un tirage de sa région.
 */
export function moeursInitiales(world: AbstractWorld, monde: MondeSim, state: WorldSimState, options: { penchants?: boolean } = {}): MoeursSim {
  const graine = graineDeLAnnee(world.seed, "moeurs", -1);
  const n = monde.siteIds.length;
  const K = monde.peupleIds.length;
  const tirer = (cle: number, a: number) => TIRAGE_DU_PEUPLE * (2 * tirage(graine, cle, a) - 1);
  // V4-272 : seule une histoire neuve penche ; un instantané plus ancien garde le tirage d'avant.
  const penchants = options.penchants ? penchantsDesPeuples(world, monde.peupleIds) : null;
  const peuples = new Array<number>(K * NB_AXES);
  for (let k = 0; k < K; k++) for (let a = 0; a < NB_AXES; a++) peuples[k * NB_AXES + a] = borne(tirer(k, a) + (penchants?.[k]!.moeurs[a] ?? 0));
  const villes = new Array<number>(n * NB_AXES);
  const p = state.population;
  for (let i = 0; i < n; i++) {
    // Une ville pas encore fondée n'a pas de parts : elle prend le peuple du pays, que ses colons trouveront sur place.
    const habitee = state.sites[i].founded;
    for (let a = 0; a < NB_AXES; a++) {
      const duPays = tirer(1_000_000 + monde.region[i], a);
      let v = 0;
      for (let k = 0; k <= K; k++) {
        const part = habitee ? (p.parts[i * p.nbParts + k] ?? 0) : k === monde.peuple[i] ? 1 : 0;
        if (part > 0) v += part * (k < K ? peuples[k * NB_AXES + a] : duPays);
      }
      villes[i * NB_AXES + a] = borne(v + ECART_DE_DEPART * (2 * tirage(graine, 2_000_000 + i, a) - 1));
    }
  }
  const intimes = intimesInitiaux(world, monde, state, villes, penchants);
  return { villes, peuples, intimes, ...valeursInitiales(world, monde, state, villes, intimes, penchants, false) };
}

/**
 * V4-270 (specs/societes.md §1.2) — ce que les dix valeurs d'avant de la ville
 * `i` font attendre de la valeur nouvelle `a` (−1 à 1). `intimes` absent : les
 * mœurs seules.
 */
function attenduDesValeurs(villes: ArrayLike<number>, intimes: ArrayLike<number> | undefined, i: number, a: number): number {
  let v = 0;
  for (const [axe, poids] of PENCHANTS_VALEURS[a]) v += poids * (axe < NB_AXES ? villes[i * NB_AXES + axe] : (intimes?.[i * NB_INTIMES + axe - NB_AXES] ?? 0));
  return borne(v);
}

/**
 * V4-270 — les valeurs nouvelles au départ : chaque peuple les tire (entre
 * −0,8 et 0,8, penchées par son milieu), une ville naît avec celles de ses
 * peuples, à 0,15 près. `ancien` : un instantané plus ancien les reçoit à son
 * premier passage, 60 % du tirage du peuple, 40 % de ce que ses mœurs et son
 * intime font attendre. Une graine propre : aucun tirage d'avant ne bouge.
 */
export function valeursInitiales(world: AbstractWorld, monde: MondeSim, state: WorldSimState, villes: readonly number[], intimes: readonly number[] | undefined, penchants: readonly PenchantDuPeuple[] | null, ancien: boolean): { valeurs: number[]; valeursDesPeuples: number[] } {
  const graine = graineDeLAnnee(world.seed, "moeurs", "-1:valeurs");
  const V = NB_NOUVELLES_VALEURS;
  const K = monde.peupleIds.length;
  const p = state.population;
  const tirer = (cle: number, a: number) => TIRAGE_DU_PEUPLE * (2 * tirage(graine, cle, a) - 1);
  const valeursDesPeuples = new Array<number>(K * V);
  for (let k = 0; k < K; k++) for (let a = 0; a < V; a++) valeursDesPeuples[k * V + a] = borne(tirer(k, a) + (penchants?.[k]!.valeurs[a] ?? 0));
  const valeurs = new Array<number>(monde.siteIds.length * V);
  for (let i = 0; i < monde.siteIds.length; i++) {
    const habitee = state.sites[i].founded;
    for (let a = 0; a < V; a++) {
      let v = 0;
      for (let k = 0; k <= K; k++) {
        const part = habitee ? (p.parts[i * p.nbParts + k] ?? 0) : k === monde.peuple[i] ? 1 : 0;
        if (part > 0) v += part * (k < K ? valeursDesPeuples[k * V + a] : tirer(1_000_000 + monde.region[i], a));
      }
      const depart = ancien ? (1 - PART_ATTENDUE) * v + PART_ATTENDUE * attenduDesValeurs(villes, intimes, i, a) : v;
      valeurs[i * V + a] = borne(depart + ECART_DE_DEPART * (2 * tirage(graine, 2_000_000 + i, a) - 1));
    }
  }
  return { valeurs, valeursDesPeuples };
}

/** V4-270 — un instantané écrit avant les valeurs nouvelles les reçoit d'après ses peuples, ses mœurs et son intime. */
export function completerLesValeurs(world: AbstractWorld, monde: MondeSim, state: WorldSimState): void {
  const m = state.moeurs;
  if (m && m.valeurs === undefined) Object.assign(m, valeursInitiales(world, monde, state, m.villes, m.intimes, null, true));
}

/** Ce que les mœurs de la ville `i` font attendre d'un axe de l'intime (−1 à 1). */
function attenduDesMoeurs(villes: ArrayLike<number>, i: number, a: number): number {
  let v = 0;
  for (const [axe, poids] of PENCHANTS[a]) v += poids * villes[i * NB_AXES + axe];
  return borne(v);
}

/**
 * V4-49 (spec §29) — les usages de l'intime au départ, ou ceux d'un instantané
 * plus ancien : un tirage de chaque peuple, mêlé à ce que les mœurs de la ville
 * font attendre, et un écart de la ville. Après les mœurs, sans y toucher.
 */
export function intimesInitiaux(world: AbstractWorld, monde: MondeSim, state: WorldSimState, villes: readonly number[], penchants: readonly PenchantDuPeuple[] | null = null): number[] {
  const graine = graineDeLAnnee(world.seed, "moeurs", -2);
  const K = monde.peupleIds.length;
  const p = state.population;
  const tirer = (cle: number, a: number) => TIRAGE_DU_PEUPLE * (2 * tirage(graine, cle, a) - 1);
  const out = new Array<number>(monde.siteIds.length * NB_INTIMES);
  for (let i = 0; i < monde.siteIds.length; i++) {
    const habitee = state.sites[i].founded;
    for (let a = 0; a < NB_INTIMES; a++) {
      let v = 0;
      for (let k = 0; k <= K; k++) {
        const part = habitee ? (p.parts[i * p.nbParts + k] ?? 0) : k === monde.peuple[i] ? 1 : 0;
        if (part > 0) v += part * (k < K ? borne(tirer(k, a) + (penchants?.[k]!.intimes[a] ?? 0)) : tirer(1_000_000 + monde.region[i], a));
      }
      out[i * NB_INTIMES + a] = borne((1 - PART_DES_MOEURS) * v + PART_DES_MOEURS * attenduDesMoeurs(villes, i, a) + ECART_DE_DEPART * (2 * tirage(graine, 2_000_000 + i, a) - 1));
    }
  }
  return out;
}

/** V4-49 — un instantané écrit avant les usages de l'intime les reçoit d'après ses mœurs et ses peuples. */
export function completerLesIntimes(world: AbstractWorld, monde: MondeSim, state: WorldSimState): void {
  if (state.moeurs && state.moeurs.intimes === undefined) state.moeurs.intimes = intimesInitiaux(world, monde, state, state.moeurs.villes);
}

export function travailMoeurs(monde: MondeSim, state: WorldSimState): TravailMoeurs {
  const n = monde.siteIds.length;
  return {
    arrivees: new Float64Array(state.moeurs ? n * NB_AXES : 0),
    delta: new Float64Array(NB_AXES),
    proximite: monde.voisinsKm.map((kms) => kms.map((km) => 1 / (1 + km / 50))),
    courant: new Float64Array(monde.regionIds.length * NB_AXES),
    indiceDe: new Map(monde.siteIds.map((id, i) => [id, i])),
    foi: new Int32Array(n),
    avant: new Float64Array(n * NB_AXES),
    arriveesIntimes: new Float64Array(state.moeurs ? n * NB_INTIMES : 0),
    deltaIntime: new Float64Array(NB_INTIMES),
    courantIntime: new Float64Array(monde.regionIds.length * NB_INTIMES),
    avantIntimes: new Float64Array(n * NB_INTIMES),
    arriveesValeurs: new Float64Array(state.moeurs ? n * NB_NOUVELLES_VALEURS : 0),
    deltaValeurs: new Float64Array(NB_NOUVELLES_VALEURS),
    courantValeurs: new Float64Array(monde.regionIds.length * NB_NOUVELLES_VALEURS),
    avantValeurs: new Float64Array(n * NB_NOUVELLES_VALEURS),
  };
}

/** Les valeurs de `vers` deviennent la moyenne des siennes et de celles de `depuis`, au prorata. */
function meler(v: number[], nb: number, vers: number, depuis: number, poidsVers: number, partis: number): void {
  const total = poidsVers + partis;
  for (let a = 0; a < nb; a++) v[vers * nb + a] = (v[vers * nb + a] * poidsVers + v[depuis * nb + a] * partis) / total;
}

/** `partis` personnes de `depuis` rejoignent `vers` : ses mœurs et ses usages deviennent la moyenne des deux, au prorata. */
export function melangerMoeurs(state: WorldSimState, vers: number, depuis: number, poidsVers: number, partis: number): void {
  const m = state.moeurs;
  if (m === undefined || poidsVers + partis <= 0) return;
  meler(m.villes, NB_AXES, vers, depuis, poidsVers, partis);
  if (m.intimes) meler(m.intimes, NB_INTIMES, vers, depuis, poidsVers, partis);
  if (m.valeurs) meler(m.valeurs, NB_NOUVELLES_VALEURS, vers, depuis, poidsVers, partis);
}

/** Les migrants de l'année, partis de `i` vers `j`. */
export function accueillirMoeurs(state: WorldSimState, t: TravailMoeurs | undefined, j: number, i: number, venus: number): void {
  const m = state.moeurs;
  if (m === undefined || t === undefined) return;
  for (let a = 0; a < NB_AXES; a++) t.arrivees[j * NB_AXES + a] += m.villes[i * NB_AXES + a] * venus;
  if (m.intimes) for (let a = 0; a < NB_INTIMES; a++) t.arriveesIntimes[j * NB_INTIMES + a] += m.intimes[i * NB_INTIMES + a] * venus;
  // Un travail plus ancien que les valeurs (un test) n'a pas leurs tableaux : elles ne voyagent pas.
  if (m.valeurs && t.arriveesValeurs.length > 0) for (let a = 0; a < NB_NOUVELLES_VALEURS; a++) t.arriveesValeurs[j * NB_NOUVELLES_VALEURS + a] += m.valeurs[i * NB_NOUVELLES_VALEURS + a] * venus;
}

/** Les arrivées de l'année se mêlent aux mœurs de `j`. */
export function appliquerArriveesMoeurs(state: WorldSimState, t: TravailMoeurs | undefined, j: number, popAvant: number, venus: number): void {
  const m = state.moeurs;
  if (m === undefined || t === undefined) return;
  const fondre = (v: number[], arrivees: Float64Array, nb: number) => {
    for (let c = j * nb; c < (j + 1) * nb; c++) {
      v[c] = (v[c] * popAvant + arrivees[c]) / (popAvant + venus);
      arrivees[c] = 0;
    }
  };
  fondre(m.villes, t.arrivees, NB_AXES);
  if (m.intimes) fondre(m.intimes, t.arriveesIntimes, NB_INTIMES);
  if (m.valeurs && t.arriveesValeurs.length > 0) fondre(m.valeurs, t.arriveesValeurs, NB_NOUVELLES_VALEURS);
}

/** V4-49 — un axe de l'intime d'une ville (−1 à 1), 0 sans cette couche. */
export function intimeDe(state: WorldSimState, i: number, axe: number): number {
  return i < 0 ? 0 : (state.moeurs?.intimes?.[i * NB_INTIMES + axe] ?? 0);
}
export const [AXE_CHOIX, AXE_PLAISIR] = [INTIMATE_AXES.indexOf("union_choice"), INTIMATE_AXES.indexOf("pleasure")];

/** L'écart entre les mœurs de deux villes, de 0 (les mêmes) à 1 (opposées en tout). */
export function ecartDesMoeurs(m: MoeursSim, i: number, j: number): number {
  let somme = 0;
  for (let a = 0; a < NB_AXES; a++) somme += Math.abs(m.villes[i * NB_AXES + a] - m.villes[j * NB_AXES + a]);
  return somme / (2 * NB_AXES);
}

/**
 * Pour le réglage (aperçu, banc de cohérence) : l'écart moyen entre deux
 * villes reliées, et entre deux villes prises loin l'une de l'autre dans
 * l'ordre des indices et tenues par deux États. Zéro quand rien n'est mesurable.
 */
export function ecartsDesMoeurs(sim: { state: WorldSimState; monde: MondeSim }): { proche: number; loin: number } {
  const m = sim.state.moeurs;
  const n = sim.monde.siteIds.length;
  const vit = (i: number) => sim.state.sites[i].founded;
  const sommes = { proche: 0, nProche: 0, loin: 0, nLoin: 0 };
  for (let i = 0; m !== undefined && i < n; i++) {
    if (!vit(i)) continue;
    for (const j of sim.monde.voisins[i]) {
      if (!vit(j)) continue;
      sommes.proche += ecartDesMoeurs(m, i, j);
      sommes.nProche += 1;
    }
    for (let k = 1; k <= 3; k++) {
      const j = (i + Math.floor((k * n) / 4)) % n;
      if (j === i || !vit(j) || sim.monde.voisins[i].includes(j) || sim.state.politique.maitre[i] === sim.state.politique.maitre[j]) continue;
      sommes.loin += ecartDesMoeurs(m, i, j);
      sommes.nLoin += 1;
    }
  }
  return { proche: sommes.nProche > 0 ? sommes.proche / sommes.nProche : 0, loin: sommes.nLoin > 0 ? sommes.loin / sommes.nLoin : 0 };
}

/** Le goût de la liberté d'une ville (−1 : on y obéit), 0 sans mœurs. */
export function liberteDe(state: WorldSimState, i: number): number {
  return state.moeurs?.villes[i * NB_AXES + AXE_LIBERTE] ?? 0;
}

/** Les migrants vont plus volontiers vers une ville ouverte : ×0,5 (fermée) à ×1,5 (ouverte) ; 1 sans mœurs. */
export function facteurDAccueil(state: WorldSimState, i: number): number {
  return 1 + 0.5 * (state.moeurs?.villes[i * NB_AXES + AXE_OUVERTURE] ?? 0);
}

/** Un État dont la capitale aime la force déclare plus souvent la guerre : ×0,6 à ×1,4 ; 1 sans mœurs ou sans capitale. */
export function facteurDeGuerre(state: WorldSimState, capitale: number): number {
  return capitale < 0 ? 1 : 1 + 0.4 * (state.moeurs?.villes[capitale * NB_AXES + AXE_FORCE] ?? 0);
}

/** V4-279 — le goût de la force d'une ville, de −1 à 1. */
export const gouteLaForce = (state: WorldSimState, i: number): number => state.moeurs?.villes[i * NB_AXES + AXE_FORCE] ?? 0;

/** Des gens épris de liberté, ou aux mœurs loin de celles de la capitale, se révoltent plus : ×0,5 à ×2 (pur). */
export function facteurDeRevolte(liberte: number, ecart: number): number {
  return Math.min(2, Math.max(0.5, 1 + 0.5 * liberte + 2 * (ecart - 0.15)));
}

export function stepMoeurs(state: WorldSimState, year: number, graine: number, monde: MondeSim, t: TravailMoeurs): void {
  const m = state.moeurs;
  if (m === undefined) return;
  // V4-270 : les valeurs nouvelles d'abord, sur les mœurs du début de l'année, avec leur propre graine.
  if (m.valeurs && (year - state.startYear) % PAS_DES_VALEURS === 0) stepValeurs(state, m, year, monde, t);
  if ((year - state.startYear) % PAS_DES_MOEURS !== 0) return;
  const A = NB_AXES;
  const n = monde.siteIds.length;
  const v = t.avant;
  v.set(m.villes);
  const pop = state.population.pop;
  const maitre = state.politique.maitre;
  const relation = state.politique.relation;
  const r = state.religions;
  const h = PAS_DES_MOEURS;
  // Somme de deux uniformes, recentrée : écart type 1, bornée à ±2,45.
  const bruit = (cle: number, k: number) => (tirage(graine, cle, k) + tirage(graine, cle, k + 1) - 1) * Math.sqrt(6);

  for (let g = 0; g < monde.regionIds.length; g++) for (let a = 0; a < A; a++) t.courant[g * A + a] = COURANT * bruit(1_000_000 + g, 2 * a);

  // V4-49 : les usages de l'intime suivent les mêmes chemins, avec leurs propres tirages.
  const B = NB_INTIMES;
  const w = t.avantIntimes;
  const intimes = m.intimes;
  if (intimes) {
    w.set(intimes);
    for (let g = 0; g < monde.regionIds.length; g++) for (let a = 0; a < B; a++) t.courantIntime[g * B + a] = COURANT * bruit(3_000_000 + g, 2 * a);
  }

  for (let i = 0; i < n; i++) t.foi[i] = !state.sites[i].founded ? -2 : r ? religionPremiere(r, i) : -1;

  for (let i = 0; i < n; i++) {
    if (t.foi[i] === -2) continue;
    const d = t.delta;
    d.fill(0);
    const di = t.deltaIntime;
    di.fill(0);
    let peur = 0;
    let paix = 0;
    const e = maitre[i] ?? -1;
    const foi = t.foi[i];
    const voisins = monde.voisins[i];
    // Ce qui passe par les routes : une ville fermée au commerce ou aux étrangers se laisse moins gagner.
    const passage = state.economie.ouverture[i] * (1 + 0.5 * v[i * A + AXE_OUVERTURE]);
    for (let q = 0; q < voisins.length; q++) {
      const j = voisins[q];
      if (t.foi[j] === -2) continue;
      const f = maitre[j] ?? -1;
      const poids = (t.proximite[i][q] * pop[j]) / (pop[i] + pop[j] + 1);
      const craint = e >= 0 && f >= 0 && e !== f && relation[e][f] < CRAINTE;
      if (craint) peur = Math.max(peur, t.proximite[i][q]);
      else if (e >= 0 && f >= 0 && e !== f) paix = Math.max(paix, t.proximite[i][q]);
      const pas = craint ? -RAIDISSEMENT * poids : CONTACT * poids * passage * (foi >= 0 && t.foi[j] === foi ? MEME_FOI : 1);
      for (let a = 0; a < A; a++) d[a] += pas * (v[j * A + a] - v[i * A + a]);
      for (let a = 0; a < B; a++) di[a] += pas * (w[j * B + a] - w[i * B + a]);
    }

    const siege = e >= 0 ? state.states[e] : undefined;
    const c = siege ? (t.indiceDe.get(siege.capitales[siege.capitales.length - 1]?.[1] ?? siege.capitalSiteId) ?? -1) : -1;
    if (c >= 0 && c !== i && state.sites[c].founded) {
      const memoire = state.politique.maitres[i];
      const depuis = memoire[memoire.length - 1]?.[0] ?? state.startYear;
      const conquise = depuis > (state.population.fondeeEn[i] ?? state.startYear) && monde.peuple[c] !== monde.peuple[i] && encoreRaide(state, monde, i, c, year - depuis, year);
      if (conquise) peur = 1;
      else {
        for (let a = 0; a < A; a++) d[a] += TUTELLE * (v[c * A + a] - v[i * A + a]);
        for (let a = 0; a < B; a++) di[a] += TUTELLE * (w[c * B + a] - w[i * B + a]);
      }
    }
    const climat = peur > 0 ? peur : -PAIX_AUX_FRONTIERES * paix;
    d[AXE_OUVERTURE] -= FERMETURE * climat;
    d[AXE_FORCE] += ARMEMENT * climat;
    // V4-52 : ce que son courant prêche finit par se sentir.
    if (foi >= 0) for (const x of r!.ecarts[foi]) for (const [a, force] of PRECHE[x]) d[a] += PIETE_DU_COURANT * force;

    const inflexion = Math.floor(tirage(graine, i, 0) * A);
    // V4-40 : une vallée isolée s'écarte plus vite, moitié plus au bout du monde.
    const inflexionIci = INFLEXION * (1 + SEUL_AU_MONDE * monde.isolement[i]) * bruit(i, 1);
    // V4-41 : un peuple qui vit longtemps change moins vite.
    const elan = oubliDeLaVille(state, monde, i);
    for (let a = 0; a < A; a++) {
      const k = i * A + a;
      const hasard = t.courant[monde.region[i] * A + a] + (a === inflexion ? inflexionIci : 0);
      m.villes[k] = borne(v[k] + elan * (h * (d[a] - RETOUR * v[k]) + hasard));
    }
    if (intimes === undefined) continue;
    const inflexionIntime = Math.floor(tirage(graine, 4_000_000 + i, 0) * B);
    const inflexionLa = INFLEXION * (1 + SEUL_AU_MONDE * monde.isolement[i]) * bruit(4_000_000 + i, 1);
    for (let a = 0; a < B; a++) {
      const k = i * B + a;
      const hasard = t.courantIntime[monde.region[i] * B + a] + (a === inflexionIntime ? inflexionLa : 0);
      intimes[k] = borne(w[k] + elan * (h * (di[a] - RETOUR * w[k] + ATTRAIT_DES_MOEURS * (attenduDesMoeurs(v, i, a) - w[k])) + hasard));
    }
  }
}

/**
 * V4-270 (specs/societes.md §1.2) — la dérive des valeurs nouvelles, tous les
 * dix ans, dix ans d'un coup : mêmes chemins que les mœurs (courant de la
 * région, inflexion de la ville, retour à la mesure, voisines reliées, tutelle,
 * crainte qui raidit), et l'attrait lent de ce que les mœurs et l'intime font
 * attendre. Les traces poussent dans `reponses.ts`, les migrants dans
 * `migrations.ts`. Graine propre (`année:valeurs`) : rien d'autre ne bouge.
 */
function stepValeurs(state: WorldSimState, m: MoeursSim, year: number, monde: MondeSim, t: TravailMoeurs): void {
  const graine = graineDeLAnnee(monde.graine, "moeurs", `${year}:valeurs`);
  const V = NB_NOUVELLES_VALEURS;
  const n = monde.siteIds.length;
  const valeurs = m.valeurs!;
  const w = t.avantValeurs;
  w.set(valeurs);
  const mv = m.villes;
  const pop = state.population.pop;
  const maitre = state.politique.maitre;
  const relation = state.politique.relation;
  const r = state.religions;
  const h = PAS_DES_VALEURS;
  const bruit = (cle: number, k: number) => (tirage(graine, cle, k) + tirage(graine, cle, k + 1) - 1) * Math.sqrt(6);
  for (let g = 0; g < monde.regionIds.length; g++) for (let a = 0; a < V; a++) t.courantValeurs[g * V + a] = COURANT * bruit(1_000_000 + g, 2 * a);
  // Relevée une fois par ville : chaque voisine la relisait (V4-233). `stepMoeurs` la relève de nouveau après.
  const fois = t.foi;
  for (let i = 0; i < n; i++) fois[i] = !state.sites[i].founded ? -2 : r ? religionPremiere(r, i) : -1;
  for (let i = 0; i < n; i++) {
    const foi = fois[i];
    if (foi === -2) continue;
    const d = t.deltaValeurs;
    d.fill(0);
    const e = maitre[i] ?? -1;
    const passage = state.economie.ouverture[i] * (1 + 0.5 * mv[i * NB_AXES + AXE_OUVERTURE]);
    const voisins = monde.voisins[i];
    for (let q = 0; q < voisins.length; q++) {
      const j = voisins[q];
      if (!state.sites[j].founded) continue;
      const f = maitre[j] ?? -1;
      const poids = (t.proximite[i][q] * pop[j]) / (pop[i] + pop[j] + 1);
      const craint = e >= 0 && f >= 0 && e !== f && relation[e][f] < CRAINTE;
      const pas = craint ? -RAIDISSEMENT * poids : CONTACT * poids * passage * (foi >= 0 && fois[j] === foi ? MEME_FOI : 1);
      for (let a = 0; a < V; a++) d[a] += pas * (w[j * V + a] - w[i * V + a]);
    }
    const siege = e >= 0 ? state.states[e] : undefined;
    const c = siege ? (t.indiceDe.get(siege.capitales[siege.capitales.length - 1]?.[1] ?? siege.capitalSiteId) ?? -1) : -1;
    if (c >= 0 && c !== i && state.sites[c].founded) {
      const memoire = state.politique.maitres[i];
      const depuis = memoire[memoire.length - 1]?.[0] ?? state.startYear;
      const conquise = depuis > (state.population.fondeeEn[i] ?? state.startYear) && monde.peuple[c] !== monde.peuple[i] && encoreRaide(state, monde, i, c, year - depuis, year);
      if (!conquise) for (let a = 0; a < V; a++) d[a] += TUTELLE * (w[c * V + a] - w[i * V + a]);
    }
    const inflexion = Math.floor(tirage(graine, i, 0) * V);
    const inflexionIci = INFLEXION * (1 + SEUL_AU_MONDE * monde.isolement[i]) * bruit(i, 1);
    const elan = oubliDeLaVille(state, monde, i);
    for (let a = 0; a < V; a++) {
      const k = i * V + a;
      const hasard = t.courantValeurs[monde.region[i] * V + a] + (a === inflexion ? inflexionIci : 0);
      valeurs[k] = borne(w[k] + elan * (h * (d[a] - RETOUR * w[k] + ATTRAIT_DES_MOEURS * (attenduDesValeurs(mv, m.intimes, i, a) - w[k])) + hasard));
    }
  }
}

/** Les mœurs à plat de rang `i` (une ville, un peuple), en dixièmes. */
export function moresAuRang(valeurs: readonly number[], i: number): Mores {
  return Array.from({ length: NB_AXES }, (_, a) => Math.round(10 * (valeurs[i * NB_AXES + a] ?? 0)) || 0) as Mores;
}

/** V4-270 — les dix-huit valeurs nouvelles de rang `i` (une ville, un peuple), en dixièmes. */
export function valuesAuRang(valeurs: readonly number[], i: number): number[] {
  return Array.from({ length: NB_NOUVELLES_VALEURS }, (_, a) => Math.round(10 * (valeurs[i * NB_NOUVELLES_VALEURS + a] ?? 0)) || 0);
}

/** V4-49 — les usages de l'intime de la ville `i`, en dixièmes. */
export function intimatesAuRang(valeurs: readonly number[], i: number): Intimates {
  return Array.from({ length: NB_INTIMES }, (_, a) => Math.round(10 * (valeurs[i * NB_INTIMES + a] ?? 0)) || 0) as Intimates;
}
