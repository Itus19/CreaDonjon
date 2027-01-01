import { MORES_AXES } from "../../moeurs";
import { deriveSeed } from "../../seed";
import { ENCADRE, INTERDIT, LIBRE, PART_ORDINAIRE, TAXE, TENU } from "../../vice";
import type { HistoryEvent } from "../simulate";
import { tirage } from "./couches";
import type { TravailEconomie } from "./economie";
import type { WorldSimState } from "./etat";
import { eventId, type Cause } from "./journal";
import { gardeDeLEtat, misere } from "./garde";
import type { MondeSim } from "./monde";
import { assurerTaillePolitique, voisinages, type TravailPolitique } from "./politique";

/**
 * V4-217 (specs/histoire-du-monde.md §13.5) — les drogues et les commerces du
 * vice dans une société. Chaque ville garde deux parts, qui suivent lentement
 * une cible : ceux qui consomment une drogue, et le poids des tripots, des
 * maisons closes et des combats. Chaque État garde un statut légal par
 * commerce, tiré une fois d'après ses mœurs ; il ne change ensuite que pour
 * une cause : une crise de la drogue, ou une dette.
 *
 * **Aucun dé** hors du statut de départ : tout découle de la misère, de la
 * guerre, des plantes qui poussent et des routes qui les portent.
 */
export interface ViceSim {
  /** Par ville, de 0 à 0,4 : la part des gens qui consomment, et le poids des trois autres commerces. */
  consommateurs: number[];
  vice: number[];
  /** Par ville : depuis quand la part de consommateurs dépasse le seuil d'une crise. */
  hautDepuis: (number | null)[];
  /** Par État : le statut de chaque commerce (`COMMERCES_DE_L_OMBRE`) ; vide tant que l'État n'est pas né. */
  statut: number[][];
  /** Par État : la dernière politique, l'année de son dernier interdit sur la drogue, et la fin des soins en cours. */
  politiqueEn: (number | null)[];
  interditEn: (number | null)[];
  soinJusqua: (number | null)[];
  /** Par État, la crise de la drogue en cours : son début, sa cause, la dernière réponse. */
  criseEn: (number | null)[];
  criseCause: (CauseDeCrise | null)[];
  reponse: (Reponse | null)[];
  /** Les villes touchées par la crise en cours (indices). */
  criseVilles: number[][];
}
export type CauseDeCrise = "misere" | "famine" | "guerre" | "trafic";
type Reponse = "ban" | "tax" | "state_run" | "regulate" | "care";

const PART_MAX = 0.4;
/**
 * La couche passe tous les cinq ans (budget du §13.9), un cinquième des États
 * chaque année pour que les crises ne tombent pas toutes la même : ces parts
 * sont lentes. Une part rejoint sa cible d'un dixième de l'écart par an.
 */
const PERIODE = 5;
const RYTHME = 1 - 0.9 ** PERIODE;
/**
 * La cible des consommateurs. Le terme qui compte est le produit : la drogue
 * prend là où elle arrive **et** où la vie est dure (le carré : une gêne
 * ordinaire ne suffit pas). Une ville misérable où rien n'arrive, ou une ville
 * aisée au milieu des pavots, restent des villes ordinaires.
 */
const CONSO = { base: 0.01, misere: 0.04, guerre: 0.02, prise: 2, interdit: 0.5, soin: 0.03 };
const GUERRE_RECENTE = 10;
/** La cible du vice. */
const VICE = { base: 0.03, misere: 0.05, trafic: 0.04, port: 0.03, interdit: 0.04 };
/** Au-dessus de 0,12, chaque centième de consommateurs retire un demi-centième de revenu. */
const SEUIL_DU_REVENU = 0.12;
const POIDS_DU_REVENU = 0.5;
/** Ce que rapporte un commerce, en années de recette, pour une part de 1 : taxé, encadré ou tenu ; ce que coûte un interdit. */
const RECETTE: readonly number[] = [0, 0.3, 0.5, 0.5, -0.1];
/** La crise : cinq ans au-dessus de 0,15 ; finie quand trop peu de villes passent encore 0,12. */
const CRISE_SEUIL = 0.15;
const CRISE_FIN = 0.12;
const CRISE_ANNEES = 5;
/** … et dans trois villes de l'État sur dix : une ville perdue n'est pas la crise d'un royaume. */
const CRISE_VILLES = 0.3;
/** Une crise qui dure appelle une autre réponse dix ans après ; les soins durent autant. */
const REPONSE_SUIVANTE = 10;
/** Un État à court ne touche à ces commerces qu'une fois en quarante ans. */
const REPOS = 40;
/** Interdire ce qu'un voisin vend lui-même : la relation tombe, et la guerre a une raison de plus pendant trente ans. */
const RELATION_PERDUE = 0.2;
const RANCOEUR_DU_COMMERCE = 30;
/** Les seuils d'un cran de trafic (§13.2) sur le plus gros lien d'une ville. */
const CRANS_DU_TRAFIC = [50, 300, 1_500, 6_000];

const A = MORES_AXES.length;
const LIBERTE = MORES_AXES.indexOf("freedom");
const OUVERTURE = MORES_AXES.indexOf("openness");
const PIETE = MORES_AXES.indexOf("piety");
const ENTRAIDE = MORES_AXES.indexOf("mutual_aid");

const vit = (state: WorldSimState, e: number): boolean => state.states[e].founded && state.states[e].mort === null;
/** L'abondance des drogues dans une ville : celles de sa terre, ou celles que ses routes ouvertes lui apportent, pesée par leur rareté dans ce monde. */
const abondanceDe = (state: WorldSimState, monde: MondeSim, i: number): number => Math.max(monde.drogueLocale[i], monde.drogueVenue[i] * state.economie.ouverture[i]) * monde.rareteDesDrogues;

type Emit = (event: HistoryEvent, cause?: Cause) => void;

export function viceDeDepart(villes: number): ViceSim {
  return {
    consommateurs: new Array<number>(villes).fill(PART_ORDINAIRE.consommateurs),
    vice: new Array<number>(villes).fill(PART_ORDINAIRE.vice),
    hautDepuis: new Array<number | null>(villes).fill(null),
    statut: [], politiqueEn: [], interditEn: [], soinJusqua: [], criseEn: [], criseCause: [], reponse: [], criseVilles: [],
  };
}

function assurerTaille(v: ViceSim, etats: number): void {
  while (v.statut.length < etats) {
    v.statut.push([]);
    v.politiqueEn.push(null);
    v.interditEn.push(null);
    v.soinJusqua.push(null);
    v.criseEn.push(null);
    v.criseCause.push(null);
    v.reponse.push(null);
    v.criseVilles.push([]);
  }
}

/** Le cran du trafic, de 0 (désert) à 1 (grand axe). */
export function cranDuTrafic(trafic: number): number {
  let k = 0;
  while (k < CRANS_DU_TRAFIC.length && trafic >= CRANS_DU_TRAFIC[k]) k += 1;
  return k / CRANS_DU_TRAFIC.length;
}

/** Ce vers quoi va la part de consommateurs d'une ville (pur). */
export function cibleDesConsommateurs(p: { misere: number; guerre: boolean; abondance: number; interdit: boolean; garde: number; soin: boolean }): number {
  const c = CONSO.base + CONSO.misere * p.misere + (p.guerre ? CONSO.guerre : 0) + CONSO.prise * p.abondance * p.misere ** 2;
  // Le plafond avant l'interdit : même là où tout le monde consomme, l'interdit et les soins se voient.
  return Math.max(0, Math.min(PART_MAX, c) * (p.interdit ? 1 - CONSO.interdit * p.garde : 1) - (p.soin ? CONSO.soin : 0));
}

/** Ce vers quoi va le poids des autres commerces ; `interdits` : la part d'entre eux que l'État interdit (0 à 1) (pur). */
export function cibleDuVice(p: { misere: number; trafic: number; port: boolean; interdits: number; garde: number }): number {
  const c = VICE.base + VICE.misere * p.misere + VICE.trafic * p.trafic + (p.port ? VICE.port : 0) - VICE.interdit * p.garde * p.interdits;
  return Math.min(PART_MAX, Math.max(0, c));
}

/** Ce que la drogue laisse du revenu d'une ville : 1 jusqu'à 0,12 de consommateurs, jamais moins de 0,86. */
export function facteurDuVice(state: WorldSimState, i: number): number {
  const part = state.vice?.consommateurs[i] ?? 0;
  return part > SEUIL_DU_REVENU ? 1 - POIDS_DU_REVENU * (part - SEUIL_DU_REVENU) : 1;
}

/** L'interdit de `chez` prive `vendeur`, qui tient la drogue lui-même : l'édit qui l'a posé (`null` : aucun, ou trop ancien). */
export function interditQuiPrive(state: WorldSimState, chez: number, vendeur: number, year: number): string | null {
  const v = state.vice;
  const depuis = v?.interditEn[chez] ?? null;
  if (v === undefined || depuis === null || year - depuis > RANCOEUR_DU_COMMERCE) return null;
  return v.statut[chez]?.[0] === INTERDIT && v.statut[vendeur]?.[0] === TENU ? eventId("vice_policy", depuis, state.states[chez].id) : null;
}

const moeur = (state: WorldSimState, capitale: number, axe: number): number => (capitale < 0 ? 0 : (state.moeurs?.villes[capitale * A + axe] ?? 0));

/** Les statuts d'un État à sa naissance, tirés une fois : une société pieuse ou d'ordre interdit plus, une société libre laisse faire. */
function statutsDeDepart(state: WorldSimState, e: number, capitale: number, graine: number): number[] {
  const liberte = moeur(state, capitale, LIBERTE);
  const poids = [3 * (1 + liberte), 3, 1 + moeur(state, capitale, OUVERTURE), 1 - liberte, 2 * (1 + moeur(state, capitale, PIETE)) * (1 - liberte)];
  const total = poids.reduce((s, p) => s + p, 0);
  const g = deriveSeed(graine, "history:vice:statut", state.states[e].id);
  return [0, 1, 2, 3].map((commerce) => {
    let reste = tirage(g, commerce, 0) * total;
    for (let s = 0; s < poids.length; s++) if ((reste -= poids[s]) < 0) return s;
    return LIBRE;
  });
}

/** La réponse d'un État à sa crise : la plus forte de celles que ses mœurs, son trésor et sa garde lui ouvrent, sauf la précédente. */
function repondre(state: WorldSimState, v: ViceSim, e: number, capitale: number, garde: number): Reponse {
  const statut = v.statut[e][0];
  const piete = moeur(state, capitale, PIETE);
  const richesse = capitale >= 0 ? state.economie.richesse[capitale] : 0;
  const tresor = state.economie.tresor[e];
  const ordre = moeur(state, capitale, LIBERTE) < 0;
  let choisie: Reponse = "care";
  let fort = -1;
  const peser = (r: Reponse, force: number, change: boolean) => {
    if (!change || r === v.reponse[e] || force <= fort) return;
    fort = force;
    choisie = r;
  };
  peser("ban", garde > 0.6 || piete > 0.25 ? 0.5 + Math.max(garde - 0.6, piete) : -1, statut !== INTERDIT);
  peser("state_run", tresor < 1 && ordre ? 0.6 + (1 - tresor) / 5 : -1, statut !== TENU);
  peser("tax", tresor < 1 && !ordre ? 0.6 + (1 - tresor) / 5 : -1, statut !== TAXE);
  peser("regulate", richesse > 1.2 ? 0.6 + 0.5 * moeur(state, capitale, OUVERTURE) : -1, statut !== ENCADRE);
  peser("care", 0.5 + 0.5 * moeur(state, capitale, ENTRAIDE), true);
  return choisie;
}
const STATUT_DE: Readonly<Record<Exclude<Reponse, "care">, number>> = { ban: INTERDIT, tax: TAXE, state_run: TENU, regulate: ENCADRE };

/** Change le statut d'un commerce (ou ouvre des soins) et l'écrit ; un interdit fâche les voisins qui vendent la drogue eux-mêmes. */
function decreter(state: WorldSimState, monde: MondeSim, v: ViceSim, e: number, commerce: number, reponse: Reponse, year: number, tp: TravailPolitique, cause: Cause, emit: Emit): void {
  const avant = v.statut[e][commerce];
  const apres = reponse === "care" ? avant : STATUT_DE[reponse];
  v.statut[e][commerce] = apres;
  v.politiqueEn[e] = year;
  if (reponse === "care") v.soinJusqua[e] = year + REPONSE_SUIVANTE;
  emit({ kind: "vice_policy", year, stateId: state.states[e].id, trade: commerce, from: avant, to: apres }, cause);
  if (commerce !== 0 || apres !== INTERDIT) return;
  v.interditEn[e] = year;
  // La politique ne met ses tableaux à jour que plus tard dans l'année : à la reprise d'un monde les voisins ne sont pas
  // encore connus, un État né l'an dernier n'y a pas sa place, une ville désertée y compte encore. On les relève donc
  // toujours ici, pour que dix fois un an vaillent dix ans.
  assurerTaillePolitique(state, monde, tp);
  voisinages(state, monde, tp);
  const S = state.states.length;
  const rel = state.politique.relation;
  for (let f = 0; f < S; f++) {
    if (f === e || tp.voisin[e * S + f] !== 1 || v.statut[f]?.[0] !== TENU) continue;
    rel[e][f] = rel[f][e] = Math.max(-1, rel[e][f] - RELATION_PERDUE);
  }
}

/** Ce qui pèse le plus sur la ville où la part est la plus haute. */
function causeDeLaCrise(state: WorldSimState, i: number, guerre: boolean, abondance: number): CauseDeCrise {
  const m = misere(state, i);
  if (guerre && CONSO.guerre >= CONSO.misere * m + CONSO.prise * abondance * m ** 2) return "guerre";
  if (abondance > m) return "trafic";
  return state.recoltes.famineDebut[i] !== null ? "famine" : "misere";
}

function finirLaCrise(state: WorldSimState, v: ViceSim, e: number, fin: number | null, monde: MondeSim, emit: Emit): void {
  const debut = v.criseEn[e];
  if (debut === null) return;
  emit({ kind: "drug_crisis", year: debut, endYear: fin, stateId: state.states[e].id, siteIds: v.criseVilles[e].map((i) => monde.siteIds[i]) }, { kind: v.criseCause[e] ?? "misere", because: [] });
  v.criseEn[e] = null;
  v.criseCause[e] = null;
  v.reponse[e] = null;
  v.criseVilles[e] = [];
}

export function stepVice(state: WorldSimState, year: number, graine: number, monde: MondeSim, t: TravailEconomie, tp: TravailPolitique, emit: Emit): void {
  const v = state.vice;
  if (v === undefined) return;
  const S = state.states.length;
  assurerTaille(v, S);
  const maitre = state.politique.maitre;
  const derniereGuerre = state.politique.derniereGuerre;
  const n = monde.siteIds.length;
  // Les États vus cette année : `premier`, puis un sur cinq ; les villes libres (−1) avec le rang 4.
  const premier = ((-year % PERIODE) + PERIODE) % PERIODE;
  const garde = new Float64Array(S);
  const interdits = new Float64Array(S);
  const recente = new Uint8Array(S);
  const conso = new Float64Array(S);
  const autres = new Float64Array(S);
  const pire = new Int32Array(S).fill(-1);
  const hautes = new Int32Array(S);
  const encore = new Int32Array(S);
  for (let e = premier; e < S; e += PERIODE) {
    if (!vit(state, e)) continue;
    if (v.statut[e].length === 0) v.statut[e] = statutsDeDepart(state, e, tp.capitale[e] ?? -1, graine);
    garde[e] = gardeDeLEtat(state, e);
    const derniere = derniereGuerre[e];
    if (derniere !== null && year - derniere < GUERRE_RECENTE) recente[e] = 1;
    const s = v.statut[e];
    interdits[e] = ((s[1] === INTERDIT ? 1 : 0) + (s[2] === INTERDIT ? 1 : 0) + (s[3] === INTERDIT ? 1 : 0)) / 3;
  }
  const gardeLibre = gardeDeLEtat(state, -1);

  // 1. Les deux parts de chaque ville.
  for (let i = 0; i < n; i++) {
    const e = maitre[i];
    if ((e + PERIODE) % PERIODE !== premier) continue;
    if (!state.sites[i].founded) {
      v.hautDepuis[i] = null;
      continue;
    }
    const m = misere(state, i);
    // V4-219 : la servitude enrichit la ville, pas les gens qu'elle tient ; pour eux, la vie est dure quoi qu'il arrive.
    const vecue = Math.min(1, m + (state.servitude?.asservis[i] ?? 0));
    const g = e >= 0 ? garde[e] : gardeLibre;
    let trafic = 0;
    for (let k = t.debut[i]; k < t.debut[i + 1]; k++) if (t.volume[k] > trafic) trafic = t.volume[k];
    const cc = cibleDesConsommateurs({ misere: vecue, guerre: e >= 0 && recente[e] === 1, abondance: abondanceDe(state, monde, i), interdit: e >= 0 && v.statut[e][0] === INTERDIT, garde: g, soin: e >= 0 && (v.soinJusqua[e] ?? -Infinity) >= year });
    const cv = cibleDuVice({ misere: m, trafic: cranDuTrafic(trafic), port: monde.port[i] === 1, interdits: e >= 0 ? interdits[e] : 0, garde: g });
    v.consommateurs[i] += (cc - v.consommateurs[i]) * RYTHME;
    v.vice[i] += (cv - v.vice[i]) * RYTHME;
    const part = v.consommateurs[i];
    v.hautDepuis[i] = part > CRISE_SEUIL ? (v.hautDepuis[i] ?? year) : null;
    if (e < 0) continue;
    conso[e] += part;
    autres[e] += v.vice[i];
    if (part > CRISE_FIN) encore[e] += 1;
    if (year - (v.hautDepuis[i] ?? Infinity) < CRISE_ANNEES) continue;
    hautes[e] += 1;
    if (pire[e] < 0 || part > v.consommateurs[pire[e]]) pire[e] = i;
  }

  for (let e = premier; e < S; e += PERIODE) {
    // Un État né d'une bande cette année n'est pas encore dans les comptes de l'économie : sans villes connues, il n'a pas de recette (elle valait `NaN`, et son trésor aussi, pour toujours).
    if (!vit(state, e) || !(t.villes[e] > 0)) {
      finirLaCrise(state, v, e, year, monde, emit);
      continue;
    }
    // 2. La recette au trésor : ce que rapporte un commerce taxé, encadré ou tenu, ce que coûte un interdit.
    const s = v.statut[e];
    const parts = [conso[e] / t.villes[e], autres[e] / t.villes[e] / 3];
    let recette = RECETTE[s[0]] * parts[0];
    for (let c = 1; c < 4; c++) recette += RECETTE[s[c]] * parts[1];
    state.economie.tresor[e] += recette * PERIODE;

    // 3. La crise de la drogue, et ce que l'État y répond.
    const seuil = CRISE_VILLES * t.villes[e];
    if (v.criseEn[e] === null && pire[e] >= 0 && hautes[e] >= seuil) {
      v.criseEn[e] = year;
      v.criseCause[e] = causeDeLaCrise(state, pire[e], recente[e] === 1, abondanceDe(state, monde, pire[e]));
      v.criseVilles[e] = [];
    }
    const debut = v.criseEn[e];
    if (debut !== null) {
      for (let i = 0; i < n; i++) if (maitre[i] === e && v.hautDepuis[i] !== null && !v.criseVilles[e].includes(i)) v.criseVilles[e].push(i);
      if (encore[e] < seuil) finirLaCrise(state, v, e, year, monde, emit);
      else if (v.politiqueEn[e] === null || v.reponse[e] === null || year - (v.politiqueEn[e] ?? 0) >= REPONSE_SUIVANTE) {
        const r = repondre(state, v, e, tp.capitale[e] ?? -1, garde[e]);
        decreter(state, monde, v, e, 0, r, year, tp, { kind: "crise_de_la_drogue", because: [eventId("drug_crisis", debut, state.states[e].id)] }, emit);
        v.reponse[e] = r;
      }
      continue;
    }

    // 4. Un État qui s'endette taxe le commerce qui rapporterait le plus, ou le prend en main : même un interdit cède, si l'on n'y est pas trop pieux.
    const dette = state.monnaie?.detteEn[e] ?? null;
    if (dette === null || year - dette >= PERIODE || year - (v.politiqueEn[e] ?? -Infinity) < REPOS) continue;
    const pieux = moeur(state, tp.capitale[e] ?? -1, PIETE) > 0.25;
    let choisi = -1;
    for (let c = 0; c < 4; c++) {
      if (s[c] !== LIBRE && (s[c] !== INTERDIT || pieux)) continue;
      if (choisi < 0 || parts[c === 0 ? 0 : 1] > parts[choisi === 0 ? 0 : 1]) choisi = c;
    }
    if (choisi >= 0) decreter(state, monde, v, e, choisi, moeur(state, tp.capitale[e] ?? -1, LIBERTE) < 0 ? "state_run" : "tax", year, tp, { kind: "dette", because: [eventId("debt", dette, state.states[e].id)] }, emit);
  }
}

/** À la clôture : les crises qui durent encore s'écrivent sans fin. */
export function finishVice(state: WorldSimState, monde: MondeSim, emit: Emit): void {
  const v = state.vice;
  if (v) for (let e = 0; e < v.criseEn.length; e++) finirLaCrise(state, v, e, null, monde, emit);
}
