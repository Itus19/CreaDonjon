import * as Co from "./couches";
import { guerresDUneAnnee, type PopulationSim, type WorldSimState } from "./etat";
import type { Cause, FacteurDInstabilite } from "./journal";
import { oubliDeLaVille } from "./longevite";
import type { MondeSim } from "./monde";
import type { AbstractWorld } from "../../world";
import type { HistoryEvent } from "../simulate";
import { ecartDesMoeurs, liberteDe } from "./moeurs";
import { scandaleEntreVilles } from "./scandales";
import { debutDeLaConvergence } from "./population";
import { stabiliteDesTraces } from "./reponses";
import { troubleDeLEtat } from "./trones";

/**
 * V3.2-191, première partie (specs/histoire-du-monde.md §5.6, lignes
 * directrices du ticket) — La politique : qui existe au départ (États anciens
 * de la carte, États du passé), le maître de chaque ville et sa mémoire, la
 * stabilité de chaque État et sa cause, les relations entre États voisins.
 * Les guerres jouées et la paix (deuxième partie) sont dans `guerres.ts` ;
 * les révoltes, sécessions et effondrements (troisième partie) viennent ensuite.
 */

const tirage = Co.tirage;

/** Un État de la carte est ancien (il existe au départ) avec la chance `borne(300 / âge, 0,25, 1)`. */
const AGE_ANCIEN = 300;
const ANCIEN_MIN = 0.25;
/** Un État du passé naît dans une ville libre de plus de 2 000 âmes, à plus de deux liens de toute capitale. */
const PASSE_POPULATION = 2_000;
const PASSE_LIENS = 2;
/** La stabilité tend vers sa cible de 5 % de l'écart par an. */
const STABILITE_PAS = 0.05;
/** Une ville est loin à plus de cinq liens de sa capitale. */
const LIENS_LOIN = 5;
/** Les relations dérivent vers 0 de 2 % par an ; une guerre les met à −1, la paix à −0,5. */
const RELATION_DERIVE = 0.02;
const RELATION_GUERRE = -1;
const RELATION_PAIX = -0.5;
const RELATION_ENNEMI_COMMUN = 0.02;
const RELATION_COMMERCE = 0.01;
/** V3.2-192 — la cible de stabilité d'un État hors carte perd 0,02 par an de fenêtre. */
const CONVERGENCE_MALUS = 0.02;
/** Une ville libre se rallie à un État voisin avec la chance de 2 % par an. */
const RALLIEMENT = 0.02;
/** Sous 0,15, la stabilité est au plus bas (dix ans de suite : l'effondrement, troisième partie). */
const STABILITE_BASSE = 0.15;
/** Une défaite pèse sur la stabilité pendant dix ans. */
const DEFAITE_DUREE = 10;

/** V4-35 — des mœurs divisées pèsent sur la stabilité (−0,3 à l'écart le plus grand) ; des gens qui obéissent la tiennent (±0,05). */
const MOEURS_DIVISEES = 0.3;
const OBEISSANCE = 0.05;

type Emit = (event: HistoryEvent, cause?: Cause) => void;

/** Le nom d'un État du passé, d'après la taille de sa capitale. */

/** V4-270 (§1.5) — ce que chaque scandale ôte au bon voisinage, et le plafond : la moitié. */
export const USURE_PAR_SCANDALE = 0.05;
export const USURE_MAX = 0.5;

/** La part du bon voisinage que les scandales entre deux capitales usent (0 à `USURE_MAX`), dans les deux sens. */
export function usureDuScandale(state: WorldSimState, monde: MondeSim, a: number, b: number, year: number): number {
  if (a < 0 || b < 0) return 0;
  return Math.min(USURE_MAX, USURE_PAR_SCANDALE * (scandaleEntreVilles(state, monde, a, b, year) + scandaleEntreVilles(state, monde, b, a, year)));
}

export function nomDEtatDuPasse(capitale: string, population: number): string {
  const titre = population < 5_000 ? "Cité" : population < 20_000 ? "Marche" : population < 80_000 ? "Royaume" : "Empire";
  return /^[aeiouyàâäéèêëîïôöùûüh]/i.test(capitale) ? `${titre} d'${capitale}` : `${titre} de ${capitale}`;
}

/** Ce que le départ fixe : les États anciens de la carte, les États du passé, le maître de chaque ville qui existe au départ. */
export interface PlanPolitique {
  /** Par État de la carte (dans l'ordre de `world.states`) : il existe au départ. */
  ancien: boolean[];
  /** Par État de la carte : l'année où il naîtra, s'il n'est pas ancien et que sa capitale existe déjà ; sinon `null`. */
  naissancePrevue: (number | null)[];
  passes: Array<{ id: string; name: string; cultureId: string | null; capitalSiteId: string }>;
  /** Par ville : son maître au départ (indice d'État, les États du passé après ceux de la carte), −1 : libre. */
  maitre: number[];
}

/** Les distances en liens depuis un ensemble de villes (parcours en largeur sur tous les liens). */
export function liensDepuis(monde: MondeSim, sources: readonly number[]): Int32Array {
  const dist = new Int32Array(monde.siteIds.length).fill(-1);
  const file: number[] = [];
  for (const s of sources) {
    dist[s] = 0;
    file.push(s);
  }
  for (let k = 0; k < file.length; k++) {
    const a = file[k];
    for (const b of monde.voisins[a]) {
      if (dist[b] >= 0) continue;
      dist[b] = dist[a] + 1;
      file.push(b);
    }
  }
  return dist;
}

export function planPolitique(world: AbstractWorld, monde: MondeSim, years: number, population: PopulationSim): PlanPolitique {
  const n = monde.siteIds.length;
  const start = world.presentYear - years;
  const convergence = debutDeLaConvergence(world.presentYear, years);
  const graine = Co.graineDeLAnnee(world.seed, "politique", start - 1);
  const indice = new Map(monde.siteIds.map((id, i) => [id, i]));
  const existe = (i: number) => population.fondeeEn[i] === start;
  const chance = Math.min(1, Math.max(ANCIEN_MIN, AGE_ANCIEN / years));

  const ancien: boolean[] = [];
  const naissancePrevue: (number | null)[] = [];
  world.states.forEach((s, e) => {
    const c = indice.get(s.capitalSiteId) ?? -1;
    const capitaleExiste = c >= 0 && existe(c);
    const estAncien = capitaleExiste && tirage(graine, e, 0) < chance;
    ancien.push(estAncien);
    // Sa capitale existe mais lui pas encore : il naîtra pendant la phase libre (une sécession, en attendant la troisième partie).
    naissancePrevue.push(capitaleExiste && !estAncien ? start + 1 + Math.floor(tirage(graine, e, 1) * Math.max(1, convergence - start - 1)) : null);
  });

  const etatDeLaCarte = new Map(world.states.map((s, e) => [s.id, e]));
  const maitre = new Array<number>(n).fill(-1);
  for (let i = 0; i < n; i++) {
    if (!existe(i)) continue;
    const site = world.sites.find((s) => s.id === monde.siteIds[i]);
    const e = site?.stateId ? (etatDeLaCarte.get(site.stateId) ?? -1) : -1;
    if (e >= 0 && ancien[e]) maitre[i] = e;
  }

  // Les États du passé : un dans chaque plus grande ville libre, tant qu'il en reste de plus de 2 000 âmes loin de toute capitale.
  const capitales = world.states.flatMap((s, e) => (ancien[e] ? [indice.get(s.capitalSiteId) ?? -1] : [])).filter((c) => c >= 0);
  const passes: PlanPolitique["passes"] = [];
  const capitaleDuPasse: number[] = [];
  const nomDeVille = new Map(world.sites.map((s) => [s.id, s.name]));
  for (;;) {
    const dist = liensDepuis(monde, capitales);
    let choisie = -1;
    for (let i = 0; i < n; i++) {
      if (!existe(i) || maitre[i] >= 0 || population.pop[i] <= PASSE_POPULATION) continue;
      if (dist[i] >= 0 && dist[i] <= PASSE_LIENS) continue;
      if (choisie < 0 || population.pop[i] > population.pop[choisie]) choisie = i;
    }
    if (choisie < 0) break;
    const id = monde.siteIds[choisie];
    const peuple = monde.peuple[choisie];
    passes.push({
      id: `x-${start}-${id}`,
      name: nomDEtatDuPasse(nomDeVille.get(id) ?? id, population.pop[choisie]),
      cultureId: peuple < monde.peupleIds.length ? monde.peupleIds[peuple] : null,
      capitalSiteId: id,
    });
    capitales.push(choisie);
    capitaleDuPasse.push(choisie);
    maitre[choisie] = world.states.length + passes.length - 1;
  }

  // Chaque État du passé prend les villes libres du départ plus proches de sa capitale que de toute autre.
  if (capitaleDuPasse.length > 0) {
    const proche = new Int32Array(n).fill(-1);
    const dist = new Int32Array(n).fill(-1);
    const file: number[] = [];
    for (const c of capitales) {
      dist[c] = 0;
      proche[c] = c;
      file.push(c);
    }
    for (let k = 0; k < file.length; k++) {
      const a = file[k];
      for (const b of monde.voisins[a]) {
        if (dist[b] >= 0) continue;
        dist[b] = dist[a] + 1;
        proche[b] = proche[a];
        file.push(b);
      }
    }
    for (let i = 0; i < n; i++) {
      if (!existe(i) || maitre[i] >= 0 || proche[i] < 0) continue;
      const k = capitaleDuPasse.indexOf(proche[i]);
      if (k >= 0) maitre[i] = world.states.length + k;
    }
  }
  return { ancien, naissancePrevue, passes, maitre };
}

/** Ce que la couche garde entre deux années sans le mettre dans l'état : des index recalculés quand la carte politique change. */
export interface TravailPolitique {
  /** La ville de la capitale de chaque État (−1 : inconnue). */
  capitale: Int32Array;
  /** Par ville : l'État de la carte qui la tient au présent (indice), −1 : aucun. */
  etatDeLaCarte: Int32Array;
  /** Les distances en liens de chaque ville à la capitale de chaque État (`e × n + i`), recalculées quand la capitale change. */
  liens: Int32Array[];
  liensDeLaCapitale: Int32Array;
  /** Les États voisins (un lien relie une ville de l'un à une ville de l'autre), recalculés quand un maître change. */
  voisin: Uint8Array;
  carteChangee: boolean;
  /** Par État, cette année : en guerre (et avec qui), villes, pop, villes en famine, malades, pop d'un autre peuple, villes loin. */
  enGuerre: Uint8Array;
  guerre: Uint8Array;
  /** V4-233 — par paire : une guerre commence cette année ; une guerre a fini l'an passé. */
  debutDeGuerre: Uint8Array;
  finDeGuerre: Uint8Array;
  /** Les États vivants de l'année (brouillon). */
  vivants: number[];
  villes: Int32Array;
  pop: Float64Array;
  affamees: Int32Array;
  malades: Int32Array;
  autres: Float64Array;
  loin: Int32Array;
  /** V4-35 — par État, pondérés par la population : l'écart des mœurs de ses villes à celles de la capitale, et leur goût de la liberté. */
  ecartMoeurs: Float64Array;
  liberte: Float64Array;
  /** V4-36 — par État, pondéré par la population : ce que les traces de ses villes ajoutent à sa stabilité. */
  traces: Float64Array;
  paires: Map<string, [number, number]>;
  /**
   * V3.2-192 — la fenêtre de convergence (`Infinity` quand la couche est
   * coupée) : son début, et le début de la phase stricte, où une ville ne
   * change plus de maître que pour aller à son maître de la carte.
   */
  convergence: number;
  stricte: number;
  /** V4-266 — le présent est libre : un État de la carte est mortel comme les autres. */
  libre: boolean;
}

/** Un État de la carte doit vivre encore au présent, sauf si le présent est libre (V4-266). */
export const peutDisparaitre = (state: WorldSimState, e: number, t: Pick<TravailPolitique, "libre">): boolean => t.libre || state.states[e]!.passe;

export function travailPolitique(state: WorldSimState, monde: MondeSim): TravailPolitique {
  const S = state.states.length;
  const indiceEtat = new Map(state.states.map((s, e) => [s.id, e]));
  const paires = new Map<string, [number, number]>();
  for (let a = 0; a < S; a++) {
    for (let b = a + 1; b < S; b++) {
      const x = state.states[a].id;
      const y = state.states[b].id;
      paires.set(x < y ? `${x}|${y}` : `${y}|${x}`, [a, b]);
    }
  }
  const indice = new Map(monde.siteIds.map((id, i) => [id, i]));
  return {
    // La capitale du jour, pas celle de la carte : un prêteur ou une défaite a pu la déplacer depuis (sinon, le jeu année par année la ramenait chaque année).
    capitale: Int32Array.from(state.states, (s) => indice.get(s.capitales[s.capitales.length - 1]?.[1] ?? s.capitalSiteId) ?? -1),
    etatDeLaCarte: Int32Array.from(state.sites, (s) => (s.stateId === null ? -1 : (indiceEtat.get(s.stateId) ?? -1))),
    liens: state.states.map(() => new Int32Array(0)),
    liensDeLaCapitale: new Int32Array(S).fill(-2),
    voisin: new Uint8Array(S * S),
    carteChangee: true,
    enGuerre: new Uint8Array(S),
    guerre: new Uint8Array(S * S),
    debutDeGuerre: new Uint8Array(S * S),
    finDeGuerre: new Uint8Array(S * S),
    vivants: [],
    villes: new Int32Array(S),
    pop: new Float64Array(S),
    affamees: new Int32Array(S),
    malades: new Int32Array(S),
    autres: new Float64Array(S),
    loin: new Int32Array(S),
    ecartMoeurs: new Float64Array(S),
    liberte: new Float64Array(S),
    traces: new Float64Array(S),
    paires,
    convergence: Infinity,
    stricte: Infinity,
    libre: false,
  };
}

/**
 * V3.2-192 — en phase stricte, une ville vivante ne change de maître que pour
 * aller à son maître de la carte (ou devenir libre si celui-ci n'existe pas) :
 * le nombre de villes mal tenues ne peut que baisser.
 */
export function changementPermis(state: WorldSimState, i: number, e: number, t: TravailPolitique): boolean {
  if (state.year < t.stricte || !state.sites[i].founded) return true;
  const carte = t.etatDeLaCarte[i];
  if (e === carte) return true;
  return e === -1 && (carte < 0 || !state.states[carte].founded);
}

/** Donne la ville `i` à l'État `e` (−1 : libre), et l'inscrit dans sa mémoire ; rend `false` si la phase stricte l'interdit. */
export function changerDeMaitre(state: WorldSimState, i: number, e: number, year: number, t: TravailPolitique): boolean {
  const pol = state.politique;
  if (pol.maitre[i] === e) return true;
  if (!changementPermis(state, i, e, t)) return false;
  pol.maitre[i] = e;
  pol.maitres[i].push([year, e]);
  t.carteChangee = true;
  return true;
}

/** V4-232 — la dette pèse 0,03 par an, au plus autant qu'une défaite : au-delà, on s'y est fait, et l'État ne s'effondre pas d'elle seule. */
const DETTE_MAX = 0.2;

/** La cible de la stabilité et le terme négatif le plus lourd (pur). */
export function cibleDeStabilite(termes: {
  paix: boolean;
  richesse: number;
  famine: number;
  malades: number;
  defaite: boolean;
  anneesDeDette: number;
  autrePeuple: number;
  loin: number;
  usurpation: boolean;
  /** V4-35 — l'écart moyen des mœurs à celles de la capitale (0 à 1), et le goût moyen de la liberté (−1 à 1). */
  ecartMoeurs?: number;
  liberte?: number;
  /** V4-36 — ce que les lois et les coutumes nées des crises ajoutent ou retirent. */
  traces?: number;
  /** V4-44 — une régence ou une crise de succession. */
  trone?: number;
}): { cible: number; cause: FacteurDInstabilite | null } {
  // Sans tableau ni objet neuf : appelé pour chaque État chaque année (spec §12.2).
  const famine = 0.15 * termes.famine;
  const epidemie = 0.1 * termes.malades;
  const defaite = termes.defaite ? 0.2 : 0;
  const dette = Math.min(DETTE_MAX, 0.03 * termes.anneesDeDette);
  const peuples = 0.2 * termes.autrePeuple;
  const eloignement = 0.1 * termes.loin;
  const usurpation = termes.usurpation ? 0.1 : 0;
  const succession = termes.trone ?? 0;
  const moeurs = MOEURS_DIVISEES * (termes.ecartMoeurs ?? 0);
  // La pauvreté compte déjà dans le terme de richesse : elle peut être la cause, elle ne s'ajoute pas.
  const cible =
    0.7 +
    (termes.paix ? 0.1 : 0) +
    0.1 * (termes.richesse - 1) -
    OBEISSANCE * (termes.liberte ?? 0) +
    (termes.traces ?? 0) -
    (famine + epidemie + defaite + dette + peuples + eloignement + usurpation + succession + moeurs);
  let cause: FacteurDInstabilite | null = null;
  let pire = 0;
  const peser = (nom: FacteurDInstabilite, poids: number) => {
    if (poids <= pire) return;
    pire = poids;
    cause = nom;
  };
  peser("pauvrete", Math.max(0, -0.1 * (termes.richesse - 1)));
  peser("famine", famine);
  peser("epidemie", epidemie);
  peser("defaite", defaite);
  peser("dette", dette);
  peser("peuples", peuples);
  peser("eloignement", eloignement);
  peser("usurpation", usurpation);
  peser("succession", succession);
  peser("moeurs", moeurs);
  return { cible: Math.min(1, Math.max(0, cible)), cause };
}

/** Les guerres de l'année (les périodes réservées dans `busy`), par État et par paire, et les paires où une guerre commence ou a fini l'an passé. */
function guerresDeLAnnee(state: WorldSimState, year: number, t: TravailPolitique): void {
  const S = state.states.length;
  t.enGuerre.fill(0);
  t.guerre.fill(0);
  t.debutDeGuerre.fill(0);
  t.finDeGuerre.fill(0);
  const { enCours, commencees, finies } = guerresDUneAnnee(state, year);
  const marquer = (cles: readonly string[], table: Uint8Array) => {
    for (const key of cles) {
      const paire = t.paires.get(key);
      if (paire === undefined) continue;
      table[paire[0] * S + paire[1]] = 1;
      table[paire[1] * S + paire[0]] = 1;
      if (table !== t.guerre) continue;
      t.enGuerre[paire[0]] = 1;
      t.enGuerre[paire[1]] = 1;
    }
  };
  marquer(enCours, t.guerre);
  marquer(commencees, t.debutDeGuerre);
  marquer(finies, t.finDeGuerre);
}

/** Recalcule les voisinages entre États d'après les maîtres des villes vivantes. */
export function voisinages(state: WorldSimState, monde: MondeSim, t: TravailPolitique): void {
  const S = state.states.length;
  const maitre = state.politique.maitre;
  t.voisin.fill(0);
  for (let i = 0; i < monde.siteIds.length; i++) {
    const a = maitre[i];
    if (a < 0 || !state.sites[i].founded) continue;
    for (const j of monde.voisins[i]) {
      const b = maitre[j];
      if (b < 0 || b === a || !state.sites[j].founded) continue;
      t.voisin[a * S + b] = 1;
      t.voisin[b * S + a] = 1;
    }
  }
  t.carteChangee = false;
}

/**
 * Fait naître l'État `e` à sa capitale (qui doit être vivante) ; il prend aussi
 * les villes libres de la carte qui sont à lui. `cause` : celle de la naissance
 * au journal ; `null` pour une colonie, que la fondation de sa capitale dit déjà.
 */
export function naitre(state: WorldSimState, e: number, year: number, monde: MondeSim, t: TravailPolitique, cause: Cause | null, emit: Emit): void {
  const etat = state.states[e];
  const c = t.capitale[e];
  etat.founded = true;
  etat.naissance = year;
  etat.capitales.push([year, etat.capitalSiteId]);
  const ancien = state.politique.maitre[c];
  changerDeMaitre(state, c, e, year, t);
  for (let i = 0; i < monde.siteIds.length; i++) {
    if (state.sites[i].founded && state.politique.maitre[i] < 0 && state.sites[i].stateId === etat.id) changerDeMaitre(state, i, e, year, t);
  }
  if (cause !== null) {
    emit({ kind: "state_birth", year, stateId: etat.id, capitalSiteId: etat.capitalSiteId, fromStateId: ancien >= 0 ? state.states[ancien].id : null }, cause);
  }
}

/**
 * V3.2-191 (troisième partie) — met les tableaux de travail à la taille des
 * États, qui grandissent (sécessions) : les tableaux par État sont recopiés,
 * ceux par paire refaits (ils se recalculent chaque année).
 */
export function assurerTaillePolitique(state: WorldSimState, monde: MondeSim, t: TravailPolitique): void {
  const S = state.states.length;
  const avant = t.capitale.length;
  if (avant === S) return;
  const indice = new Map(monde.siteIds.map((id, i) => [id, i]));
  const capitale = new Int32Array(S);
  capitale.set(t.capitale);
  const liensDeLaCapitale = new Int32Array(S).fill(-2);
  liensDeLaCapitale.set(t.liensDeLaCapitale);
  for (let e = avant; e < S; e++) {
    const etat = state.states[e];
    capitale[e] = indice.get(etat.capitales[etat.capitales.length - 1]?.[1] ?? etat.capitalSiteId) ?? -1;
    t.liens.push(new Int32Array(0));
    for (let a = 0; a < e; a++) {
      const x = state.states[a].id;
      const y = etat.id;
      t.paires.set(x < y ? `${x}|${y}` : `${y}|${x}`, [a, e]);
    }
  }
  t.capitale = capitale;
  t.liensDeLaCapitale = liensDeLaCapitale;
  t.voisin = new Uint8Array(S * S);
  t.guerre = new Uint8Array(S * S);
  t.debutDeGuerre = new Uint8Array(S * S);
  t.finDeGuerre = new Uint8Array(S * S);
  t.enGuerre = new Uint8Array(S);
  t.villes = new Int32Array(S);
  t.pop = new Float64Array(S);
  t.affamees = new Int32Array(S);
  t.malades = new Int32Array(S);
  t.autres = new Float64Array(S);
  t.loin = new Int32Array(S);
  t.ecartMoeurs = new Float64Array(S);
  t.liberte = new Float64Array(S);
  t.traces = new Float64Array(S);
  t.carteChangee = true;
}

export function stepPolitique(state: WorldSimState, year: number, monde: MondeSim, t: TravailPolitique, emit: Emit, graine = 0): void {
  assurerTaillePolitique(state, monde, t);
  const pol = state.politique;
  const p = state.population;
  const n = monde.siteIds.length;
  const S = state.states.length;

  // 1. Les naissances : un État de la carte dont la capitale vient d'être fondée (la couche population l'a fait vivre),
  // ou dont la date prévue est venue (sa capitale existait déjà, tenue par un autre ou libre).
  for (let e = 0; e < S; e++) {
    const etat = state.states[e];
    if (etat.founded && etat.naissance === null && etat.mort === null) naitre(state, e, year, monde, t, null, emit);
    else if (!etat.founded && pol.naissancePrevue[e] === year && t.capitale[e] >= 0 && state.sites[t.capitale[e]].founded) naitre(state, e, year, monde, t, { kind: "limite", because: [] }, emit);
  }

  // 2. Les villes fondées ou désertées : une ville neuve va à l'État de la carte qui la tient au présent s'il vit,
  // sinon au maître de sa voisine vivante la plus proche ; une ville désertée n'a plus de maître.
  for (let i = 0; i < n; i++) {
    const vivante = state.sites[i].founded;
    if (!vivante) {
      if (pol.maitre[i] >= 0) changerDeMaitre(state, i, -1, year, t);
      continue;
    }
    if (pol.fondeeVue[i] === p.fondeeEn[i]) {
      // Écart aux lignes directrices (troisième partie) : une ville libre se rallie peu à peu au maître de sa voisine
      // la plus proche (2 % par an), sinon le monde ancien reste fait d'États qui ne se touchent pas.
      if (pol.maitre[i] >= 0 || tirage(graine, i, 0) >= RALLIEMENT) continue;
    }
    pol.fondeeVue[i] = p.fondeeEn[i];
    const k = t.etatDeLaCarte[i];
    let e = k >= 0 && state.states[k].founded ? k : -1;
    if (e < 0 && year < t.convergence) {
      let km = Infinity;
      const voisins = monde.voisins[i];
      for (let v = 0; v < voisins.length; v++) {
        const j = voisins[v];
        if (!state.sites[j].founded || pol.maitre[j] < 0 || monde.voisinsKm[i][v] >= km) continue;
        km = monde.voisinsKm[i][v];
        e = pol.maitre[j];
      }
    }
    if (e >= 0) changerDeMaitre(state, i, e, year, t);
  }
  if (t.carteChangee) voisinages(state, monde, t);

  // 3. Les relations entre États voisins : la guerre, la paix, la dérive, l'ennemi commun, le commerce.
  guerresDeLAnnee(state, year, t);
  // Les paires d'États vivants seulement : en deux mille ans, les morts sont dix fois plus nombreux (V4-233).
  t.vivants.length = 0;
  for (let e = 0; e < S; e++) if (state.states[e].founded) t.vivants.push(e);
  const oubli = state.states.map((s, e) => (s.founded ? oubliDeLaVille(state, monde, t.capitale[e]) : 1));
  for (let x = 0; x < t.vivants.length; x++) {
    const a = t.vivants[x];
    for (let y = x + 1; y < t.vivants.length; y++) {
      const b = t.vivants[y];
      let r = pol.relation[a][b];
      // V4-41 : deux peuples à longue mémoire gardent longtemps leurs amitiés et leurs griefs.
      const derive = () => RELATION_DERIVE * 0.5 * (oubli[a] + oubli[b]);
      if (t.debutDeGuerre[a * S + b] === 1 || t.guerre[a * S + b] === 1) r = RELATION_GUERRE;
      else if (t.finDeGuerre[a * S + b] === 1) r = RELATION_PAIX;
      else if (t.voisin[a * S + b] === 1) {
        r -= derive() * r;
        let commun = false;
        // Un ennemi commun est en guerre : inutile de le chercher si `a` ne l'est pas.
        if (t.enGuerre[a] === 1) for (let c = 0; c < S && !commun; c++) commun = c !== a && c !== b && t.guerre[a * S + c] === 1 && t.guerre[b * S + c] === 1;
        if (commun) r += RELATION_ENNEMI_COMMUN;
        // V4-270 : chaque scandale entre les deux capitales use le bon voisinage du commerce, au plus de moitié.
        if (t.guerre[a * S + b] === 0) r += RELATION_COMMERCE * (1 - usureDuScandale(state, monde, t.capitale[a], t.capitale[b], year));
      } else r -= derive() * r;
      r = Math.min(1, Math.max(-1, r));
      pol.relation[a][b] = r;
      pol.relation[b][a] = r;
    }
  }

  // 4. La stabilité de chaque État vivant, vers sa cible ; l'étendue la plus grande.
  t.villes.fill(0);
  t.pop.fill(0);
  t.affamees.fill(0);
  t.malades.fill(0);
  t.autres.fill(0);
  t.loin.fill(0);
  t.ecartMoeurs.fill(0);
  t.liberte.fill(0);
  t.traces.fill(0);
  for (let e = 0; e < S; e++) {
    const etat = state.states[e];
    if (!etat.founded) continue;
    if (t.enGuerre[e] === 1) pol.derniereGuerre[e] = year;
    const c = t.capitale[e];
    if (c >= 0 && t.liensDeLaCapitale[e] !== c) {
      t.liens[e] = liensDepuis(monde, [c]);
      t.liensDeLaCapitale[e] = c;
    }
  }
  const K = p.nbParts;
  for (let i = 0; i < n; i++) {
    const e = pol.maitre[i];
    if (e < 0 || !state.sites[i].founded) continue;
    t.villes[e] += 1;
    t.pop[e] += p.pop[i];
    t.traces[e] += p.pop[i] * stabiliteDesTraces(state, i);
    if (state.recoltes.famineDebut[i] !== null) t.affamees[e] += 1;
    if (state.catastrophes.maladeJusqua[i] !== null) t.malades[e] += 1;
    const c = t.capitale[e];
    if (c >= 0) {
      t.autres[e] += p.pop[i] * (1 - p.parts[i * K + monde.peuple[c]]);
      const d = t.liens[e][i] ?? -1;
      if (d < 0 || d > LIENS_LOIN) t.loin[e] += 1;
      if (state.moeurs) {
        t.ecartMoeurs[e] += p.pop[i] * ecartDesMoeurs(state.moeurs, i, c);
        t.liberte[e] += p.pop[i] * liberteDe(state, i);
      }
    }
  }
  for (let e = 0; e < S; e++) {
    const etat = state.states[e];
    if (!etat.founded || t.villes[e] === 0) continue;
    pol.detteDepuis[e] = state.economie.tresor[e] < 0 ? pol.detteDepuis[e] + 1 : 0;
    const derniere = pol.derniereGuerre[e];
    const { cible, cause } = cibleDeStabilite({
      paix: derniere === null || year - derniere >= 10,
      richesse: state.economie.richesseEtat[e],
      famine: t.affamees[e] / t.villes[e],
      malades: t.malades[e] / t.villes[e],
      defaite: state.guerres.defaiteEn[e] !== null && year - (state.guerres.defaiteEn[e] ?? 0) < DEFAITE_DUREE,
      anneesDeDette: pol.detteDepuis[e],
      autrePeuple: t.autres[e] / Math.max(1, t.pop[e]),
      loin: t.loin[e] / t.villes[e],
      usurpation: false,
      ecartMoeurs: t.ecartMoeurs[e] / Math.max(1, t.pop[e]),
      liberte: t.liberte[e] / Math.max(1, t.pop[e]),
      traces: t.traces[e] / Math.max(1, t.pop[e]),
      trone: troubleDeLEtat(state, e),
    });
    // V3.2-192 : dans la fenêtre de convergence, la cible d'un État hors carte baisse de 0,02 par an (cumulé).
    const malus = etat.passe && year >= t.convergence ? CONVERGENCE_MALUS * (year - t.convergence + 1) : 0;
    etat.stabilite = Math.min(1, Math.max(0, etat.stabilite + STABILITE_PAS * (Math.max(0, cible - malus) - etat.stabilite)));
    etat.causeStabilite = cause;
    pol.basDepuis[e] = etat.stabilite < STABILITE_BASSE ? pol.basDepuis[e] + 1 : 0;
    if (t.villes[e] > etat.etendueMax) {
      etat.etendueMax = t.villes[e];
      etat.etendueMaxAnnee = year;
      etat.etendueMaxVilles = [];
      for (let i = 0; i < n; i++) if (pol.maitre[i] === e && state.sites[i].founded) etat.etendueMaxVilles.push(monde.siteIds[i]);
    }
  }
}
