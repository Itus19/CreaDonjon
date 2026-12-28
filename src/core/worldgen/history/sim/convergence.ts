import * as Co from "./couches";
import type { WorldSimState } from "./etat";
import { idOf, type Cause } from "./journal";
import type { MondeSim } from "./monde";
import type { AbstractWorld } from "../../world";
import type { HistoryEvent } from "../simulate";
import { changerDeMaitre, naitre, type TravailPolitique } from "./politique";
import { conclurePaix, tomber, type TravailGuerres } from "./guerres";
import { debutDeLaConvergence } from "./population";

/**
 * V3.2-192 (specs/histoire-du-monde.md §6, lignes directrices du ticket) —
 * Tenir le présent de la carte. Le passé est libre ; dans la fenêtre de
 * convergence, la couche **penche** les autres (populations, peuples,
 * naissances des États de la carte ; les couches population, politique et
 * guerres lisent la fenêtre), puis règle ce qui reste par des événements
 * datés dans les dernières années : traités, ralliements, indépendances,
 * chutes, transferts de capitale, paix. Au présent, `ecartAuPresent` est vide.
 *
 * Elle passe en dernier dans l'année et ne tire aucun nombre hors de sa
 * graine (`history:convergence`).
 */

const tirage = Co.tirage;

type Emit = (event: HistoryEvent, cause?: Cause) => void;

/** La phase stricte : la seconde moitié de la fenêtre ; le règlement final : `min(10, F / 3)` dernières années. */
const REGLEMENT_MAX = 10;
/** Les peuples : la part du peuple de la carte gagne 3 % par an de ce qui lui manque pour être la première. */
const PEUPLE_PAS = 0.03;
/** Les motifs d'une cession hors guerre, jamais deux fois le même de suite pour la même paire. */
const MOTIFS = ["mariage", "arbitrage", "rachat", "heritage"] as const;
/** Une population est juste à une âme près. */
const POP_TOLERANCE = 0.5;

/** La fenêtre de convergence : son début, la phase stricte, le règlement final (années de départ, incluses). */
export function fenetreDeConvergence(presentYear: number, years: number): { debut: number; stricte: number; reglement: number } {
  const debut = debutDeLaConvergence(presentYear, years);
  const F = presentYear - debut;
  return { debut, stricte: presentYear - Math.floor(F / 2), reglement: presentYear - Math.max(1, Math.min(REGLEMENT_MAX, Math.floor(F / 3))) };
}

/** Ce qui diffère encore de la carte. */
export type Ecart =
  /** Une ville de la carte tenue par le mauvais maître (`tenue` ou `due` à −1 : libre). */
  | { kind: "maitre"; ville: number; tenue: number; due: number }
  | { kind: "ville_absente"; ville: number }
  | { kind: "ville_hors_carte"; ville: number }
  | { kind: "etat_absent"; etat: number }
  | { kind: "etat_en_trop"; etat: number }
  | { kind: "capitale"; etat: number; ville: number; due: number }
  | { kind: "guerre"; debut: number; chefs: [number, number] }
  | { kind: "vassal"; etat: number; suzerain: number }
  | { kind: "population"; ville: number }
  | { kind: "peuple"; ville: number };

/** La carte, en indices : le maître de chaque ville au présent et la capitale de chaque État de la carte (−1 pour un État hors carte). */
export interface CarteDuPresent {
  etat: Int32Array;
  capitale: Int32Array;
}

export function carteDuPresent(state: WorldSimState, monde: MondeSim, tp: TravailPolitique): CarteDuPresent {
  const indice = new Map(monde.siteIds.map((id, i) => [id, i]));
  return {
    etat: tp.etatDeLaCarte,
    capitale: Int32Array.from(state.states, (s) => (s.passe ? -1 : (indice.get(s.capitalSiteId) ?? -1))),
  };
}

function peuplePremier(state: WorldSimState, i: number): number {
  const p = state.population;
  const K = p.nbParts;
  let best = 0;
  for (let k = 1; k < K; k++) if (p.parts[i * K + k] > p.parts[i * K + best]) best = k;
  return best;
}

/** La mesure de l'écart au présent (pure) : ce qui diffère de la carte, dans l'ordre des villes puis des États. */
export function ecartAuPresent(state: WorldSimState, monde: MondeSim, carte: CarteDuPresent, capitales: ArrayLike<number>): Ecart[] {
  const out: Ecart[] = [];
  const maitre = state.politique.maitre;
  const p = state.population;
  for (let i = 0; i < monde.siteIds.length; i++) {
    const vivante = state.sites[i].founded;
    if (monde.horsCarte[i]) {
      if (vivante) out.push({ kind: "ville_hors_carte", ville: i });
      continue;
    }
    if (!vivante) {
      out.push({ kind: "ville_absente", ville: i });
      continue;
    }
    if (maitre[i] !== carte.etat[i]) out.push({ kind: "maitre", ville: i, tenue: maitre[i], due: carte.etat[i] });
    if (Math.abs(p.pop[i] - monde.popCarte[i]) > POP_TOLERANCE) out.push({ kind: "population", ville: i });
    const k = monde.peuple[i];
    if (k < monde.peupleIds.length && peuplePremier(state, i) !== k && p.parts[i * p.nbParts + k] < p.parts[i * p.nbParts + peuplePremier(state, i)]) out.push({ kind: "peuple", ville: i });
  }
  state.states.forEach((s, e) => {
    const vivant = s.founded && s.mort === null;
    if (!s.passe && !vivant) out.push({ kind: "etat_absent", etat: e });
    if (s.passe && vivant) out.push({ kind: "etat_en_trop", etat: e });
    if (!s.passe && vivant && capitales[e] !== carte.capitale[e]) out.push({ kind: "capitale", etat: e, ville: capitales[e], due: carte.capitale[e] });
    const su = state.guerres.suzerain[e];
    if (vivant && su >= 0) out.push({ kind: "vassal", etat: e, suzerain: su });
  });
  for (const w of state.guerres.enCours) if (!w.imposee) out.push({ kind: "guerre", debut: w.debut, chefs: [w.chefs[0], w.chefs[1]] });
  return out;
}

/** Ce que la couche garde d'une année à l'autre. */
export interface TravailConvergence {
  debut: number;
  stricte: number;
  reglement: number;
  carte: CarteDuPresent | null;
  /** Par État de la carte : l'année où il naît s'il n'existe pas encore (une guerre de la carte peut l'avancer). */
  naissance: number[];
  /** Le calendrier du règlement : la clé de chaque écart et son année. */
  calendrier: Map<string, number>;
  /** Le dernier motif de cession de chaque paire d'États. */
  motifs: Map<string, string>;
}

export function travailConvergence(world: AbstractWorld, state: WorldSimState): TravailConvergence {
  const years = state.presentYear - state.startYear;
  const f = fenetreDeConvergence(state.presentYear, years);
  const graine = Co.graineDeLAnnee(world.seed, "convergence", state.startYear - 1);
  const tiers = Math.max(1, Math.floor((state.presentYear - f.debut) / 3));
  const naissance = world.states.map((s, e) => {
    let an = f.debut + Math.floor(tirage(graine, e, 0) * tiers);
    // Avant une guerre de la carte, ses deux camps doivent exister : deux ans avant au plus tard.
    for (const a of world.anchors) {
      if (a.startYear < state.startYear) continue;
      if (a.attackers.includes(s.id) || a.defenders.includes(s.id)) an = Math.min(an, Math.max(state.startYear, a.startYear - 2));
    }
    return an;
  });
  return { ...f, carte: null, naissance, calendrier: new Map(), motifs: new Map() };
}

function vivant(state: WorldSimState, e: number): boolean {
  return e >= 0 && state.states[e].founded && state.states[e].mort === null;
}

/** L'État de la carte `e` naît : par sécession des villes que la carte lui donne (reliées à sa capitale, tenues par le même État), ou proclamé si sa capitale est libre. */
function fairNaitre(state: WorldSimState, e: number, year: number, monde: MondeSim, tp: TravailPolitique, emit: Emit): void {
  const c = tp.capitale[e];
  if (c < 0 || !state.sites[c].founded) return;
  const maitre = state.politique.maitre;
  const tenante = maitre[c];
  const groupe: number[] = [];
  if (tenante >= 0) {
    const vu = new Set([c]);
    const file = [c];
    for (let q = 0; q < file.length; q++) {
      groupe.push(file[q]);
      for (const j of monde.voisins[file[q]]) {
        if (vu.has(j) || !state.sites[j].founded || maitre[j] !== tenante || tp.etatDeLaCarte[j] !== e) continue;
        vu.add(j);
        file.push(j);
      }
    }
  }
  naitre(state, e, year, monde, tp, { kind: "limite", because: [] }, emit);
  for (const i of groupe) changerDeMaitre(state, i, e, year, tp);
}

/** La clé stable d'un écart réglable (dans l'ordre des identifiants), ou `null` s'il ne se règle pas par un événement. */
function cleDe(ec: Ecart, state: WorldSimState, monde: MondeSim): string | null {
  switch (ec.kind) {
    case "maitre":
      return `maitre:${monde.siteIds[ec.ville]}`;
    case "etat_en_trop":
    case "etat_absent":
      return `etat:${state.states[ec.etat].id}`;
    case "capitale":
      return `capitale:${state.states[ec.etat].id}`;
    case "vassal":
      return `vassal:${state.states[ec.etat].id}`;
    case "guerre":
      return `guerre:${ec.debut}:${state.states[ec.chefs[0]].id}|${state.states[ec.chefs[1]].id}`;
    default:
      return null;
  }
}

/** Le motif d'une cession, tiré à la graine de la couche, jamais le même deux fois de suite pour la paire. */
function motif(t: TravailConvergence, graine: number, cle: string, k: number): string {
  const avant = t.motifs.get(cle);
  const choix = MOTIFS.filter((m) => m !== avant);
  const m = choix[Math.floor(tirage(graine, k, 7) * choix.length)];
  t.motifs.set(cle, m);
  return m;
}

/** Les paix et rancunes qui rendent une cession plausible. */
function plausible(state: WorldSimState, pour: number, contre: number): string[] {
  const out: string[] = [];
  for (const r of state.guerres.rancunes[pour] ?? []) if (r.contre === contre && !out.includes(r.source)) out.push(r.source);
  return out;
}

/** Règle les écarts de l'année : chutes, paix, traités, ralliements, indépendances, capitales, vassalités, naissances manquées. */
function regler(state: WorldSimState, year: number, graine: number, monde: MondeSim, tp: TravailPolitique, tg: TravailGuerres, t: TravailConvergence, emit: Emit): void {
  const carte = t.carte;
  if (carte === null) return;
  const derniere = year >= state.presentYear - 1;
  const ecarts = ecartAuPresent(state, monde, carte, tp.capitale);
  if (year === t.reglement) {
    const cles = ecarts.map((ec) => cleDe(ec, state, monde)).filter((c): c is string => c !== null).sort();
    const R = state.presentYear - t.reglement;
    cles.forEach((c, r) => t.calendrier.set(c, t.reglement + (r % R)));
  }
  const ids = (e: number) => state.states[e].id;
  const echu = (ec: Ecart) => {
    const cle = cleDe(ec, state, monde);
    if (cle === null) return false;
    // Une guerre se ferme l'avant-dernière année au plus tard.
    if (ec.kind === "guerre" && year >= state.presentYear - 2) return true;
    return derniere || (t.calendrier.get(cle) ?? Infinity) <= year;
  };
  // 1. Les États de la carte encore absents naissent (proclamation) ; les États hors carte tombent.
  for (const ec of ecarts) {
    if (!echu(ec)) continue;
    if (ec.kind === "etat_absent") fairNaitre(state, ec.etat, year, monde, tp, emit);
    if (ec.kind === "etat_en_trop" && vivant(state, ec.etat)) {
      // Ses villes réglées la même année, chacune par un événement : partagées entre les États de la carte, ou libres.
      const e = ec.etat;
      const parts = new Map<number, number[]>();
      // V4-231 : la chute découle du partage de ses villes, écrit juste avant elle.
      const partages: string[] = [];
      for (let i = 0; i < monde.siteIds.length; i++) {
        if (state.politique.maitre[i] !== e || !state.sites[i].founded) continue;
        const due = carte.etat[i];
        if (due >= 0 && vivant(state, due)) parts.set(due, [...(parts.get(due) ?? []), i]);
        else if (changerDeMaitre(state, i, -1, year, tp)) emit({ kind: "independence", year, siteId: monde.siteIds[i], fromStateId: ids(e) }, { kind: "reglement", because: [] });
      }
      for (const [due, villes] of [...parts].sort((x, y) => x[0] - y[0])) {
        const cedees = villes.filter((i) => changerDeMaitre(state, i, due, year, tp));
        const partage: HistoryEvent = { kind: "treaty", year, fromStateId: ids(e), toStateId: ids(due), siteIds: cedees.map((i) => monde.siteIds[i]), motive: "partage" };
        emit(partage, { kind: "reglement", because: plausible(state, due, e) });
        partages.push(idOf(partage));
      }
      tomber(state, e, year, "reglement", { kind: "reglement", because: partages }, monde, tp, tg, emit);
    }
  }
  // 2. Les guerres inventées encore ouvertes : la paix.
  for (const ec of ecarts) {
    if (ec.kind !== "guerre" || !echu(ec)) continue;
    const w = state.guerres.enCours.find((x) => !x.imposee && x.debut === ec.debut && x.chefs[0] === ec.chefs[0] && x.chefs[1] === ec.chefs[1]);
    if (w) conclurePaix(state, w, year, monde, tp, tg, emit);
  }
  // 3. Les villes : traités (par paire), ralliements, indépendances, recalculés après les chutes et les paix.
  const restants = ecartAuPresent(state, monde, carte, tp.capitale);
  const traites = new Map<string, { de: number; vers: number; villes: number[] }>();
  for (const ec of restants) {
    if (ec.kind !== "maitre" || !echu(ec)) continue;
    const { ville, tenue, due } = ec;
    if (tenue >= 0 && due >= 0 && vivant(state, due)) {
      const cle = `${ids(tenue)}>${ids(due)}`;
      const tr = traites.get(cle) ?? { de: tenue, vers: due, villes: [] };
      tr.villes.push(ville);
      traites.set(cle, tr);
    } else if (tenue < 0 && due >= 0 && vivant(state, due)) {
      changerDeMaitre(state, ville, due, year, tp);
      emit({ kind: "rallying", year, siteId: monde.siteIds[ville], toStateId: ids(due) }, { kind: "reglement", because: [] });
    } else if (tenue >= 0 && due < 0) {
      changerDeMaitre(state, ville, -1, year, tp);
      emit({ kind: "independence", year, siteId: monde.siteIds[ville], fromStateId: ids(tenue) }, { kind: "reglement", because: [] });
    }
  }
  // Les vassalités que la carte ne connaît pas finissent dans un traité (avec ou sans villes).
  for (const ec of restants) {
    if (ec.kind !== "vassal" || !echu(ec)) continue;
    state.guerres.suzerain[ec.etat] = -1;
    const cle = `${ids(ec.etat)}>${ids(ec.suzerain)}`;
    if (!traites.has(cle)) traites.set(cle, { de: ec.etat, vers: ec.suzerain, villes: [] });
  }
  let k = 0;
  for (const [, tr] of [...traites].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    // Deux États en guerre : c'est la paix qui cède les villes.
    const w = state.guerres.enCours.find((x) => x.chefs.includes(tr.de) && x.chefs.includes(tr.vers));
    if (w && !w.imposee) conclurePaix(state, w, year, monde, tp, tg, emit);
    if (state.guerres.suzerain[tr.de] === tr.vers) state.guerres.suzerain[tr.de] = -1;
    if (state.guerres.suzerain[tr.vers] === tr.de) state.guerres.suzerain[tr.vers] = -1;
    const cedees = tr.villes.filter((i) => changerDeMaitre(state, i, tr.vers, year, tp));
    const paire = ids(tr.de) < ids(tr.vers) ? `${ids(tr.de)}|${ids(tr.vers)}` : `${ids(tr.vers)}|${ids(tr.de)}`;
    emit(
      {
        kind: "treaty",
        year,
        fromStateId: ids(tr.de),
        toStateId: ids(tr.vers),
        siteIds: cedees.map((i) => monde.siteIds[i]),
        motive: tr.villes.length === 0 ? "vassalite" : w ? "paix" : motif(t, graine, paire, k),
      },
      { kind: "reglement", because: plausible(state, tr.vers, tr.de) },
    );
    k += 1;
  }
  // 4. Les capitales.
  for (const ec of ecartAuPresent(state, monde, carte, tp.capitale)) {
    if (ec.kind !== "capitale" || !echu(ec) || ec.due < 0 || state.politique.maitre[ec.due] !== ec.etat) continue;
    const de = tp.capitale[ec.etat];
    tp.capitale[ec.etat] = ec.due;
    state.states[ec.etat].capitales.push([year, monde.siteIds[ec.due]]);
    emit({ kind: "capital_moved", year, stateId: ids(ec.etat), fromSiteId: de >= 0 ? monde.siteIds[de] : monde.siteIds[ec.due], toSiteId: monde.siteIds[ec.due] }, { kind: "reglement", because: [] });
  }
}

export function stepConvergence(state: WorldSimState, year: number, graine: number, monde: MondeSim, tp: TravailPolitique, tg: TravailGuerres, t: TravailConvergence, emit: Emit): void {
  if (t.carte === null) t.carte = carteDuPresent(state, monde, tp);

  // 1. Les États de la carte absents naissent à leur année (une guerre de la carte peut l'avancer avant la fenêtre).
  for (let e = 0; e < t.naissance.length; e++) {
    const etat = state.states[e];
    if (etat.founded || etat.mort !== null || t.naissance[e] > year) continue;
    fairNaitre(state, e, year, monde, tp, emit);
  }
  if (year < t.debut) return;

  // 2. Les populations tirées vers la carte, justes à la dernière année ; les peuples de la carte gagnent du terrain.
  const p = state.population;
  const K = p.nbParts;
  const reste = state.presentYear - year;
  const derniere = reste <= 1;
  for (let i = 0; i < monde.siteIds.length; i++) {
    if (monde.horsCarte[i] || !state.sites[i].founded) continue;
    p.pop[i] += (monde.popCarte[i] - p.pop[i]) / Math.max(1, reste);
    const kc = monde.peuple[i];
    if (kc >= monde.peupleIds.length) continue;
    let autre = 0;
    for (let k = 0; k < K; k++) if (k !== kc && p.parts[i * K + k] > autre) autre = p.parts[i * K + k];
    const avant = p.parts[i * K + kc];
    if (avant > autre) continue;
    const apres = avant + PEUPLE_PAS * (autre - avant);
    const echelle = avant < 1 ? (1 - apres) / (1 - avant) : 0;
    for (let k = 0; k < K; k++) p.parts[i * K + k] = k === kc ? apres : p.parts[i * K + k] * echelle;
    // Au dernier pas, le peuple de la carte passe juste devant (les autres parts gardent leurs proportions).
    if (derniere) {
      let max = 0;
      for (let k = 0; k < K; k++) if (k !== kc && p.parts[i * K + k] > max) max = p.parts[i * K + k];
      if (p.parts[i * K + kc] <= max) p.parts[i * K + kc] = max + 1e-6;
      let somme = 0;
      for (let k = 0; k < K; k++) somme += p.parts[i * K + k];
      for (let k = 0; k < K; k++) p.parts[i * K + k] /= somme;
    }
  }

  // 3. Le règlement final.
  if (year >= t.reglement) regler(state, year, graine, monde, tp, tg, t, emit);
}

/** L'écart au présent d'un état fini (tests, aperçu) : la carte et les capitales lues dans le monde et l'état. */
export function ecartDeLEtat(world: AbstractWorld, state: WorldSimState, monde: MondeSim): Ecart[] {
  const indiceEtat = new Map(state.states.map((s, e) => [s.id, e]));
  const indice = new Map(monde.siteIds.map((id, i) => [id, i]));
  const stateDe = new Map(world.sites.map((s) => [s.id, s.stateId]));
  const etat = Int32Array.from(monde.siteIds, (id) => {
    const s = stateDe.get(id);
    return s === undefined || s === null ? -1 : (indiceEtat.get(s) ?? -1);
  });
  const capitale = Int32Array.from(state.states, (s) => (s.passe ? -1 : (indice.get(s.capitalSiteId) ?? -1)));
  const actuelles = Int32Array.from(state.states, (s) => indice.get(s.capitales[s.capitales.length - 1]?.[1] ?? s.capitalSiteId) ?? -1);
  return ecartAuPresent(state, monde, { etat, capitale }, actuelles);
}
