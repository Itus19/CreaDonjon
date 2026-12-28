import type { HistoryEvent } from "../simulate";
import { saisonsFaites, TERMES, type WorldSimState } from "./etat";
import { eventId, type Cause } from "./journal";
import type { MondeSim } from "./monde";
import { causesDeLaVille, CAUSES, SEUIL_FAMINE } from "./recoltes";

/**
 * V4-79 (specs/faune-et-flore.md §6) — la
 * couche nature : le gibier et les prédateurs du pays de chaque ville, en
 * indices (1 : ce que ce pays porte une année ordinaire, avec les gens que la
 * carte y met).
 *
 * Elle **réagit** aux autres couches et ne leur rend rien : ni dé, ni effet
 * sur les récoltes ou la population. Ce qui la fait bouger :
 *
 * - une mauvaise année (froid, sécheresse, éruption, sauterelles) affame les
 *   bêtes comme les champs ;
 * - une famine pousse à chasser : le gibier s'effondre ;
 * - une guerre, une épidémie ou une ville qui se vide laissent les campagnes
 *   aux bêtes : le gibier revient, les loups aussi ;
 * - les prédateurs suivent le gibier avec des années de retard. Un gibier
 *   effondré alors qu'ils sont encore nombreux donne, à la première année
 *   froide, un hiver des loups : un seul tant que le gibier n'est pas revenu,
 *   car on les abat ensuite.
 *
 * Deux événements, par région : le gibier décimé (écrit à sa fin, avec ce qui
 * l'a causé) et l'hiver des loups (écrit l'année même, il cite le premier).
 */
export interface NatureSim {
  /** Par ville. */
  gibier: number[];
  predateurs: number[];
  /** Ce que la faim et les mauvaises années ont pris au gibier ces derniers temps, `PERTES` par ville. */
  perte: number[];
  /** Le gibier décimé en cours de chaque région, qui s'écrira à sa fin. */
  regionDepuis: (number | null)[];
  regionVilles: number[][];
  regionCause: (Cause | null)[];
  /** L'année de l'hiver des loups de ce gibier décimé-là : un seul à la fois. */
  regionLoups: (number | null)[];
}

export interface TravailNature {
  /** Les États en guerre cette année, par indice. */
  enGuerre: Uint8Array;
}

const PERTES = 2;
const PERTE_FAIM = 0;
const PERTE_ANNEE = 1;
/** La mémoire des pertes : une mauvaise année compte encore, de moins en moins. */
const MEMOIRE = 0.6;

/** Le gibier revient vers ce que le pays porte de 12 % de l'écart par an : une dizaine d'années après un effondrement. */
const REPOUSSE = 0.12;
/** Les prédateurs suivent le gibier de 10 % de l'écart par an : des années de retard. */
const SUIVI = 0.1;
/** La part de sa capacité qu'une ville de la carte remplit : là, le pays porte l'ordinaire. */
const REMPLISSAGE_ORDINAIRE = 0.87;
/** Une ville à moitié vide laisse un cinquième de gibier en plus ; une ville trop pleine en retire autant. */
const POIDS_DES_GENS = 0.4;
const PORTE_MIN = 0.7;
const PORTE_MAX = 1.35;
/** Une guerre ou une épidémie laisse les campagnes aux bêtes. */
const CAMPAGNES_VIDES = 0.2;
/** Une récolte sous ce seuil dit une mauvaise année pour les bêtes aussi ; la part du manque qu'elles perdent. */
const BONNE_ANNEE = 0.85;
const PERTE_PAR_MANQUE = 0.4;
/** Une ville qui a faim chasse à proportion, sans jamais prendre plus que cette part de l'année. */
const CHASSE_DE_FAIM = 1;
const CHASSE_MAX = 0.6;

// Copie locale : un import est relu à chaque accès une fois transpilé (tsx, Vitest).
const SEUIL_DE_FAIM = SEUIL_FAMINE;

const INDICE_MIN = 0.05;
export const INDICE_MAX = 1.5;
/** Sous ce niveau, le gibier est décimé ; il ne l'est plus une fois remonté au second. */
export const GIBIER_DECIME = 0.5;
export const GIBIER_REMIS = 0.7;
/** Au-dessus de ce niveau, avec un gibier décimé et une année froide, les loups viennent aux portes. */
export const LOUPS_NOMBREUX = 0.9;
/** Ce que la battue laisse de prédateurs après un hiver des loups. */
const APRES_LA_BATTUE = 0.6;

type Emit = (event: HistoryEvent, cause?: Cause) => void;

const arrondi2 = (v: number) => Math.round(v * 100) / 100;

/** Ce que le pays d'une ville porte de gibier, d'après les gens qui y vivent. */
function porteDe(pop: number, capacite: number): number {
  return Math.min(PORTE_MAX, Math.max(PORTE_MIN, 1 + POIDS_DES_GENS * (REMPLISSAGE_ORDINAIRE - pop / Math.max(1, capacite))));
}

/** La nature au départ (ou celle d'un instantané écrit avant V4-79) : à l'équilibre avec les gens du jour. */
export function natureInitiale(state: WorldSimState, monde: MondeSim): NatureSim {
  const n = monde.siteIds.length;
  const regions = monde.regionIds.length;
  const gibier = Array.from({ length: n }, (_, i) => porteDe(state.sites[i].founded ? state.population.pop[i] : 0, monde.capacite[i]));
  return {
    gibier,
    predateurs: [...gibier],
    perte: new Array<number>(n * PERTES).fill(0),
    regionDepuis: new Array<number | null>(regions).fill(null),
    regionVilles: Array.from({ length: regions }, () => []),
    regionCause: new Array<Cause | null>(regions).fill(null),
    regionLoups: new Array<number | null>(regions).fill(null),
  };
}

export function travailNature(state: WorldSimState): TravailNature {
  return { enGuerre: new Uint8Array(state.states.length) };
}

/** Les tableaux que la boucle par ville lit, pris une fois par an : elle passe 1,4 million de fois sur une longue histoire. */
export interface VueDeLaNature {
  nat: NatureSim;
  sites: WorldSimState["sites"];
  pop: readonly number[];
  capacite: ArrayLike<number>;
  indice: readonly number[];
  manque: readonly number[];
  malade: readonly (number | null)[];
}

export function vueDeLaNature(state: WorldSimState, monde: MondeSim, nat: NatureSim): VueDeLaNature {
  return { nat, sites: state.sites, pop: state.population.pop, capacite: monde.capacite, indice: state.recoltes.indice, manque: state.recoltes.manque, malade: state.catastrophes.maladeJusqua };
}

/** Une année de nature autour de la ville `i` : le même calcul pour le pas annuel et pour le rattrapage (à l'automne). */
export function vivreLaNature(v: VueDeLaNature, i: number, enGuerre: boolean): void {
  const { gibier, predateurs, perte } = v.nat;
  const habitee = v.sites[i].founded;
  const vides = habitee && (enGuerre || v.malade[i] !== null) ? CAMPAGNES_VIDES : 0;
  let g = gibier[i];
  g += REPOUSSE * (porteDe(habitee ? v.pop[i] : 0, v.capacite[i]) + vides - g);
  let faim = 0;
  let annee = 0;
  if (habitee) {
    if (v.indice[i] < BONNE_ANNEE) annee = g * PERTE_PAR_MANQUE * (BONNE_ANNEE - v.indice[i]);
    g -= annee;
    if (v.manque[i] > SEUIL_DE_FAIM) faim = g * Math.min(CHASSE_MAX, CHASSE_DE_FAIM * v.manque[i]);
    g -= faim;
  }
  const k = i * PERTES;
  perte[k + PERTE_FAIM] = MEMOIRE * perte[k + PERTE_FAIM] + faim;
  perte[k + PERTE_ANNEE] = MEMOIRE * perte[k + PERTE_ANNEE] + annee;
  gibier[i] = Math.min(INDICE_MAX, Math.max(INDICE_MIN, g));
  const p = predateurs[i];
  predateurs[i] = Math.min(INDICE_MAX, Math.max(INDICE_MIN, p + SUIVI * (gibier[i] + vides - p)));
}

/** Ce qui a décimé le gibier de la ville `i` : la famine de sa région, ou le terme de perte qui pesait le plus sur ses champs. */
function causeDe(state: WorldSimState, monde: MondeSim, i: number, year: number): Cause {
  const nat = state.nature!;
  const rec = state.recoltes;
  const r = monde.region[i];
  const debut = rec.regionFamineDebut[r];
  if (nat.perte[i * PERTES + PERTE_FAIM] >= nat.perte[i * PERTES + PERTE_ANNEE]) {
    return { kind: "famine", because: debut === null ? [] : [eventId("famine", debut, monde.regionIds[r])] };
  }
  let total = 0;
  let pire = 0;
  for (let k = 0; k < TERMES; k++) {
    total += rec.perte[i * TERMES + k];
    if (rec.perte[i * TERMES + k] > rec.perte[i * TERMES + pire]) pire = k;
  }
  const because: string[] = [];
  causesDeLaVille(state, monde, i, year, because);
  return { kind: CAUSES[pire], part: total > 0 ? arrondi2(rec.perte[i * TERMES + pire] / total) : 0, because };
}

function ecrireGibierDecime(state: WorldSimState, monde: MondeSim, r: number, fin: number | null, emit: Emit): void {
  const nat = state.nature!;
  const debut = nat.regionDepuis[r];
  if (debut === null) return;
  emit({ kind: "game_collapse", year: debut, endYear: fin, regionId: monde.regionIds[r], siteIds: nat.regionVilles[r].map((i) => monde.siteIds[i]).sort() }, nat.regionCause[r] ?? undefined);
  nat.regionDepuis[r] = null;
  nat.regionVilles[r] = [];
  nat.regionCause[r] = null;
  nat.regionLoups[r] = null;
}

/** Les États en guerre cette année, dans `t.enGuerre`. */
function marquerLesGuerres(state: WorldSimState, t: TravailNature): void {
  const S = state.states.length;
  if (t.enGuerre.length < S) t.enGuerre = new Uint8Array(S);
  else t.enGuerre.fill(0);
  for (const w of state.guerres.enCours) {
    for (const e of w.chefs) t.enGuerre[e] = 1;
    for (const camp of w.allies) for (const e of camp) t.enGuerre[e] = 1;
  }
}

/** L'automne : la récolte est rentrée, ou elle manque, et l'on chasse. */
const SAISON_DE_LA_NATURE = 2;

/**
 * V3.2-201 — la nature d'une ville rattrapée à la saison : son année se joue à
 * l'automne, après la récolte ; aucun événement (sa région s'écrira au pas
 * annuel). Un instantané d'avant V4-79 repart à l'équilibre.
 */
export function natureDeLaSaison(state: WorldSimState, monde: MondeSim, i: number, saison: number): void {
  const nat = (state.nature ??= natureInitiale(state, monde));
  if (saison !== SAISON_DE_LA_NATURE) return;
  const t = travailNature(state);
  marquerLesGuerres(state, t);
  const maitre = state.politique.maitre[i];
  vivreLaNature(vueDeLaNature(state, monde, nat), i, maitre >= 0 && t.enGuerre[maitre] === 1);
}

export function stepNature(state: WorldSimState, year: number, monde: MondeSim, t: TravailNature, emit: Emit): void {
  const nat = state.nature;
  if (nat === undefined) return;
  marquerLesGuerres(state, t);
  const n = monde.siteIds.length;
  const vue = vueDeLaNature(state, monde, nat);
  const { maitre } = state.politique;
  for (let i = 0; i < n; i++) {
    // V3.2-201 : une ville rattrapée jusqu'à l'automne a déjà vécu cette année-là.
    if (state.rattrapage !== undefined && saisonsFaites(state, i, year) > SAISON_DE_LA_NATURE) continue;
    vivreLaNature(vue, i, maitre[i] >= 0 && t.enGuerre[maitre[i]] === 1);
  }

  for (let r = 0; r < monde.regionIds.length; r++) {
    const villes = monde.regionVilles[r];
    const froid = state.climat.global + state.climat.regionTemp[r] < 0;
    let basses = 0;
    let assiegees = 0;
    let pireGibier: number = GIBIER_DECIME;
    let pireLoups = 0;
    for (const i of villes) {
      const g = nat.gibier[i];
      if (g >= GIBIER_REMIS || !state.sites[i].founded) continue;
      basses += 1;
      if (g >= GIBIER_DECIME) continue;
      if (nat.regionDepuis[r] === null) {
        nat.regionDepuis[r] = year;
        nat.regionCause[r] = causeDe(state, monde, i, year);
      }
      if (!nat.regionVilles[r].includes(i)) nat.regionVilles[r].push(i);
      if (nat.predateurs[i] <= LOUPS_NOMBREUX) continue;
      assiegees += 1;
      pireGibier = Math.min(pireGibier, g);
      pireLoups = Math.max(pireLoups, nat.predateurs[i]);
    }
    const debut = nat.regionDepuis[r];
    if (assiegees > 0 && debut !== null && froid && nat.regionLoups[r] === null) {
      nat.regionLoups[r] = year;
      const siteIds: string[] = [];
      for (const i of villes) {
        if (!state.sites[i].founded || nat.gibier[i] >= GIBIER_DECIME || nat.predateurs[i] <= LOUPS_NOMBREUX) continue;
        siteIds.push(monde.siteIds[i]);
        nat.predateurs[i] *= APRES_LA_BATTUE;
      }
      emit(
        { kind: "wolf_winter", year, regionId: monde.regionIds[r], siteIds },
        { kind: "loups", gibier: arrondi2(pireGibier), predateurs: arrondi2(pireLoups), because: [eventId("game_collapse", debut, monde.regionIds[r])] },
      );
    }
    // Il finit quand plus aucune ville du pays n'est sous le niveau remis ; une année encore basse ne le rouvre pas.
    if (debut !== null && basses === 0) ecrireGibierDecime(state, monde, r, year, emit);
  }
}

/** À la fin de la simulation : le gibier encore décimé s'écrit, sans fin. */
export function finishNature(state: WorldSimState, monde: MondeSim, emit: Emit): void {
  if (state.nature === undefined) return;
  for (let r = 0; r < monde.regionIds.length; r++) ecrireGibierDecime(state, monde, r, null, emit);
}

/** Les deux indices d'une ville en dixièmes, comme le résumé les garde ; `null` quand le pays est comme à l'ordinaire. */
export function natureAuRang(m: NatureSim, i: number): [number, number] | null {
  const gibier = Math.round(m.gibier[i] * 10);
  const predateurs = Math.round(m.predateurs[i] * 10);
  return gibier === 10 && predateurs === 10 ? null : [gibier, predateurs];
}
