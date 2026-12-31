import { facteurDeLaLevee } from "./coffres";
import { RESSOURCES, RESSOURCES_CONVOITEES } from "../../milieu";
import * as Co from "./couches";
import { oublierLesGuerresLues, pairKey, type GuerreSim, type WorldSimState } from "./etat";
import { eventId, type Cause } from "./journal";
import { facteurDeGuerre } from "./moeurs";
import { rapportDesFois } from "./religions";
import { oubliDeLaVille } from "./longevite";
import type { MondeSim } from "./monde";
import type { AbstractWorld } from "../../world";
import { interditQuiPrive } from "./vice";
import type { HistoryEvent } from "../simulate";
import { changementPermis, changerDeMaitre, type TravailPolitique, peutDisparaitre } from "./politique";
import { effetDe } from "./reponses";
import { arbitrageDesEglises, droitCommun, ligueDuPacte, uneSeuleCouronne } from "./maisons";
import { jugementsDeLAnnee, pratiquesDuScandale } from "./scandales";
import { apresLaPaix } from "./paix";
import type { Decideur } from "../../sieges";
import { duCercle, garderRancune, quiFaceA } from "./decideurs";
import { defenseDe, lies, pacteContre, pacteEntre, paroleEntre, rompre, type PacteSim } from "./pactes";

/**
 * V3.2-191, deuxième partie (specs/histoire-du-monde.md §5.6, lignes
 * directrices du ticket) — Les guerres, jouées année par année, et la paix.
 *
 * Une paire d'États voisins en paix entre en guerre selon le rapport de
 * force, les rancunes, la disette et leurs relations ; les alliés et les
 * vassaux suivent. Chaque année de guerre coûte des gens et de la richesse
 * aux villes frontalières ; le camp qui mène assiège une ville de l'autre.
 * La paix rend les villes occupées (paix blanche) ou les donne au vainqueur,
 * avec un tribut, parfois la vassalité, et une rancune du vaincu. Un État qui
 * perd sa capitale la déplace ; qui perd toutes ses villes disparaît.
 *
 * La guerre est écrite une fois, à la paix (§12.2) : l'événement `war` (de son
 * début à sa fin) puis `war_end` (le vainqueur et les clauses), que les
 * lignées (`lineages.ts`) lisent pour savoir qui a perdu.
 */

const tirage = Co.tirage;

/** V4-40 — les ressources qu'un État envie à un autre, en bits de `MondeSim.ressources`. */
const CONVOITEES = RESSOURCES_CONVOITEES.reduce((b, r) => b | (1 << RESSOURCES.indexOf(r)), 0);

type Emit = (event: HistoryEvent, cause?: Cause) => void;

/** La force : 2 % de la population en armes, selon le trésor et la stabilité. */
const FORCE_PAR_HABITANT = 0.02;
/** Un allié ou un vassal entré en guerre compte pour la moitié de sa force. */
const FORCE_ALLIE = 0.5;
/** Chance de guerre par an et par paire voisine, avant les facteurs. */
const GUERRE_BASE = 0.022;
/** Le rapport de force compte entre ×0,5 et ×2. */
const RAPPORT_MIN = 0.5;
const RAPPORT_MAX = 2;
/** Une famine dans plus d'une ville sur quatre de l'attaquant, aucune chez l'autre : la disette pousse à la guerre. */
const DISETTE_PART = 0.25;
/** V4-40 — le voisin a du métal, du sel ou des gemmes que l'on n'a pas chez soi. */
const RESSOURCE = 1.2;
/** V4-52 — l'un des deux persécute la foi de l'autre : la guerre n'en vient qu'un peu plus souvent, mais c'est au nom de la foi qu'on la déclare. */
const GUERRE_DE_FOI = 1.1;
const FOI_INVOQUEE = 1.5;
/** V4-103 — la denrée altérée du voisin, quand on n'en a pas, pousse à la guerre. */
const CONVOITISE = 1.8;
/** V4-217 — le voisin interdit la drogue que l'État vend lui-même. */
const COMMERCE_PERDU = 1.6;
/** Au-dessus de 0,6, deux États sont alliés ; l'allié entre en guerre avec la chance `relation`. */
const ALLIANCE = 0.6;
/** V4-279 — qui a juré de défendre vient presque toujours. Un trésor ruiné, ou deux guerres déjà, l'excusent : on sait qu'il ne pouvait pas. */
const PAROLE_TENUE = 0.96;
/** V4-279 — ce que garde qui a appelé en vain. */
const RANCUNE_ABANDON = 1;
/** V4-279 — trahir une trêve : dix fois plus rare que d'attaquer qui n'a rien promis ; et un ennemi désigné ensemble s'attaque trois fois plus. */
const PARJURE = 0.1;
const ATTAQUE_PROMISE = 3;
const RANCUNE_DE_PARJURE = 1.5;
/** Au plus deux guerres à la fois par État. */
const GUERRES_MAX = 2;
/** Dix ans sans guerre après une paix entre les deux mêmes États, sauf rancune de poids 3. */
const TREVE = 10;
const RANCUNE_TENACE = 3;
/** V4-52 — même une rancune tenace laisse passer ces années : on ne lève pas une armée au lendemain d'une paix. */
const TREVE_MINIMALE = 5;
/** Un vassal ne se lève pas contre son suzerain tant que la stabilité du suzerain dépasse 0,4. */
const SUZERAIN_FORT = 0.4;
/** L'aléa d'une année de guerre. */
const AVANTAGE_ALEA = 0.15;
/** Les villes frontalières perdent de 1 à 3 % de leurs gens par an, et 10 % de leur richesse. */
const PERTES_MIN = 0.01;
const PERTES_ECART = 0.02;
const PILLAGE = 0.1;
/** Au-delà de 0,6 de score, le camp qui mène prend une ville ; le score retombe de 0,3. Des murailles divisent la chance par deux. */
const SIEGE_SEUIL = 0.6;
const SIEGE_RECUL = 0.3;
const MURAILLES = 0.5;
/** Une capitale tient mieux qu'une autre ville (sa garnison, sa citadelle) : sa chance de tomber est multipliée par 0,3. */
const CAPITALE_TIENT = 0.3;
/** V3.2-192 — dans la fenêtre, l'avantage de l'année penche de 0,15 au plus vers le camp que la carte favorise. */
const ISSUE_ORIENTEE = 0.15;
/** V3.2-192 — dans la fenêtre, la chance de guerre est multipliée par `1 + GAIN_GUERRE × gain`. */
const GAIN_GUERRE = 2;
/** La lassitude : +0,12 par an, plus les pertes (part de la population du camp, ×`LASSITUDE_PERTES`). */
export const LASSITUDE_AN = 0.12;
const LASSITUDE_PERTES = 10;
/** Un camp demande la paix au-delà de `0,3 + 0,7 × stabilité` de lassitude, sous −1 de trésor, ou après huit ans. */
const PAIX_LASSITUDE = 0.3;
const PAIX_STABILITE = 0.7;
const PAIX_TRESOR = -1;
const DUREE_MAX = 8;
/** Sous 0,3 de score, la paix est blanche. */
const PAIX_BLANCHE = 0.3;
/** Le tribut : une année de recette du vaincu (au plus deux du vainqueur) ; un vassal verse 0,2 année par an. */
const TRIBUT = 1;
export const TRIBUT_MAX = 2;
export const TRIBUT_VASSAL = 0.2;
/** Rancune : 1 par ville perdue, 3 pour la capitale, 0,5 pour la défaite ; elle perd 1 % par an. */
const RANCUNE_VILLE = 1;
const RANCUNE_CAPITALE = 3;
const RANCUNE_DEFAITE = 0.5;
const RANCUNE_OUBLI = 0.01;
const RANCUNE_MIN = 0.05;

/** Ce que la couche garde d'une année à l'autre sans le mettre dans l'état. */
export interface TravailGuerres {
  /** Par ville : des murailles (la carte), le maître ou l'occupant cette année. */
  murailles: Uint8Array;
  tient: Int32Array;
  /** Par État : sa force, ses guerres en cours, sa recette (population × richesse). */
  force: Float64Array;
  nbGuerres: Int32Array;
  recette: Float64Array;
  /** Par paire d'États (`a × S + b`) : en guerre l'un contre l'autre. */
  contre: Uint8Array;
  /** V4-103 — par État : la plus petite ville qu'il tient où l'on produit une denrée altérée, −1 : aucune. */
  convoitee: Int32Array;
  /** Les villes candidates d'un siège (réutilisé). */
  candidates: number[];
  /** Le nom de chaque ville (villes de la carte et emplacements libres), pour nommer un État né d'une sécession. */
  noms: string[];
  /** Les guerres de la carte : indices des États, dans l'ordre de `world.anchors`. */
  ancres: Array<{ debut: number; fin: number | null; attaquants: number[]; defenseurs: number[] }>;
}

export function travailGuerres(world: AbstractWorld, state: WorldSimState, monde: MondeSim): TravailGuerres {
  const S = state.states.length;
  const indiceEtat = new Map(state.states.map((s, e) => [s.id, e]));
  const murs = new Map(world.sites.map((s) => [s.id, s.settlement.townFeatures?.walls === true]));
  return {
    murailles: Uint8Array.from(monde.siteIds, (id) => (murs.get(id) ? 1 : 0)),
    tient: new Int32Array(monde.siteIds.length),
    force: new Float64Array(S),
    nbGuerres: new Int32Array(S),
    recette: new Float64Array(S),
    contre: new Uint8Array(S * S),
    convoitee: new Int32Array(S),
    candidates: [],
    noms: (() => {
      const nom = new Map([...world.sites, ...(world.freeSites ?? [])].map((s) => [s.id, s.name]));
      return monde.siteIds.map((id) => nom.get(id) ?? id);
    })(),
    ancres: world.anchors.map((a) => ({
      debut: a.startYear,
      fin: a.endYear,
      attaquants: a.attackers.map((id) => indiceEtat.get(id) ?? -1).filter((e) => e >= 0),
      defenseurs: a.defenders.map((id) => indiceEtat.get(id) ?? -1).filter((e) => e >= 0),
    })),
  };
}

/** La force d'un État (non stockée) : sa population en armes, selon son trésor et sa stabilité (pur). */
export function forceDe(pop: number, tresor: number, stabilite: number): number {
  return pop * FORCE_PAR_HABITANT * (0.5 + 0.5 * Math.min(1, Math.max(0, tresor))) * (0.7 + 0.3 * stabilite);
}

/**
 * La chance par an qu'un État `a` déclare la guerre à son voisin `b` (pur),
 * et le facteur le plus lourd, qui en est la cause.
 */
export function chanceDeGuerre(termes: { forceA: number; forceB: number; rancune: number; disette: boolean; relation: number; expansionnisme: number; /** V4-103 : l'autre tient une denrée altérée, l'attaquant aucune. */ convoitise?: boolean; ressource?: boolean; foi?: boolean; /** V4-217 : son interdit prive l'attaquant d'un commerce. */ commerce?: boolean }): {
  chance: number;
  cause: NonNullable<GuerreSim["cause"]>;
} {
  const rapport = Math.min(RAPPORT_MAX, Math.max(RAPPORT_MIN, termes.forceA / Math.max(1e-9, termes.forceB)));
  // Sans tableau ni objet neuf par facteur : appelé deux fois par paire voisine et par an (spec §12.2).
  let chance = GUERRE_BASE;
  let cause: NonNullable<GuerreSim["cause"]> = "rapport_de_force";
  let pire = 0;
  const peser = (nom: NonNullable<GuerreSim["cause"]>, f: number) => {
    chance *= f;
    if (f <= pire) return;
    pire = f;
    cause = nom;
  };
  peser("rapport_de_force", rapport);
  peser("rancune", 1 + termes.rancune);
  peser("disette", termes.disette ? 2 : 1);
  peser("hostilite", 1 - termes.relation);
  peser("expansion", termes.expansionnisme);
  peser("convoitise", termes.convoitise ? CONVOITISE : 1);
  peser("commerce", termes.commerce ? COMMERCE_PERDU : 1);
  if (termes.ressource) peser("ressource", RESSOURCE);
  if (termes.foi) {
    chance *= GUERRE_DE_FOI;
    if (FOI_INVOQUEE > pire) cause = "foi";
  }
  return { chance, cause };
}

/** Le camp qui demande la paix (pur) : trop las, ruiné, ou la guerre dure depuis huit ans. */
export function demandeLaPaix(lassitude: number, stabilite: number, tresor: number, annees: number): boolean {
  return lassitude > PAIX_LASSITUDE + PAIX_STABILITE * stabilite || tresor < PAIX_TRESOR || annees >= DUREE_MAX;
}

/** Un tirage à peu près normal à partir de quatre tirages sans état. */
function gaussDe(graine: number, indice: number, n: number): number {
  return (tirage(graine, indice, n) + tirage(graine, indice, n + 1) + tirage(graine, indice, n + 2) + tirage(graine, indice, n + 3) - 2) * Math.sqrt(3);
}

function vivant(state: WorldSimState, e: number): boolean {
  return e >= 0 && state.states[e].founded && state.states[e].mort === null;
}

/**
 * Porte jusqu'à `year` la période de guerre de la paire `cle` (une guerre
 * inventée), ou en ouvre une. V4-232 : une guerre qui dure réserve aussi
 * l'année suivante, et la paix la referme à son année. La couche des guerres
 * passe après les récoltes, la population, l'économie et la politique : sans
 * cette avance, aucune d'elles ne voyait une guerre inventée (commerce ouvert,
 * armée au coût de la paix, relation d'après-guerre chaque année).
 */
function prolonger(state: WorldSimState, cle: string, debut: number, year: number): void {
  const periodes = state.busy.get(cle);
  const derniere = periodes?.[periodes.length - 1];
  if (derniere !== undefined && derniere[0] === debut) derniere[1] = year;
  else if (periodes !== undefined) periodes.push([debut, year]);
  else state.busy.set(cle, [[debut, year]]);
  oublierLesGuerresLues(state);
}

/** La cause d'une guerre, telle que le journal la garde. */
function causeDeLaGuerre(w: GuerreSim): Cause | undefined {
  if (w.cause === null) return undefined;
  const par = w.par ? { par: w.par } : {};
  if (w.cause === "scandale") return { kind: "scandale", pratiques: w.pratiques ?? [], because: w.because, ...par };
  return w.cause === "convoitise" ? { kind: "convoitise", siteId: w.convoitee ?? "", because: w.because, ...par } : { kind: w.cause, because: w.because, ...par };
}

/** Les membres d'un camp (le chef d'abord). */
function camp(w: GuerreSim, c: 0 | 1): number[] {
  return [w.chefs[c], ...w.allies[c]];
}

function forceDuCamp(w: GuerreSim, c: 0 | 1, t: TravailGuerres): number {
  let f = t.force[w.chefs[c]];
  for (const e of w.allies[c]) f += FORCE_ALLIE * t.force[e];
  return f;
}

/** Le poids des rancunes de `a` contre `b`. */
export function rancuneContre(state: WorldSimState, a: number, b: number): number {
  let poids = 0;
  for (const r of state.guerres.rancunes[a]) if (r.contre === b) poids += r.poids;
  return poids;
}

/** Les événements d'où viennent les rancunes de `a` contre `b`, relevés seulement quand une guerre éclate. */
export function sourcesDeRancune(state: WorldSimState, a: number, b: number): string[] {
  return [...new Set(state.guerres.rancunes[a].filter((r) => r.contre === b).map((r) => r.source))];
}

/** Un pays qui a faim : la famine de l'une de ses villes, telle qu'elle s'écrira. */
function faimDe(state: WorldSimState, monde: MondeSim, e: number): string[] {
  const i = state.recoltes.famineDebut.findIndex((d, k) => d !== null && state.politique.maitre[k] === e && state.sites[k].founded);
  const debut = i < 0 ? null : state.recoltes.regionFamineDebut[monde.region[i]];
  return debut === null ? [] : [eventId("famine", debut, monde.regionIds[monde.region[i]])];
}

/** V4-364 (§33.2 bis, la raison exigée) — ce que `a` peut invoquer contre `b` : une offense, une rancune de sa maison, un commerce interdit, une ville que `b` a prise à d'autres, la faim. */
export function raisonsDeGuerre(state: WorldSimState, monde: MondeSim, a: number, b: number, year: number): string[] {
  const interdit = interditQuiPrive(state, b, a, year);
  return [...new Set([
    ...sourcesDeRancune(state, a, b),
    ...(state.personnes?.rancunes ?? []).filter((r) => r[0] === a && r[1] === b).map((r) => r[4]),
    ...(interdit === null ? [] : [interdit]),
    ...state.guerres.rancunes.flatMap((l, c) => (c === a || c === b ? [] : l.filter((r) => r.contre === b && r.ville >= 0 && r.poids > MENACE_FRAICHE).map((r) => r.source))),
    ...faimDe(state, monde, a),
  ])];
}
/** Une ville prise à d'autres inquiète encore ses voisins tant que sa rancune pèse plus que cela. */
const MENACE_FRAICHE = 0.8;

/** Une trêve se tient dix ans, plus longtemps entre des peuples qui se souviennent de l'avoir signée (V4-41). */
function treveEntre(state: WorldSimState, monde: MondeSim, a: number, b: number): number {
  return TREVE / Math.max(oubliDeLaVille(state, monde, a), oubliDeLaVille(state, monde, b));
}

/** La force d'un État vivant, avec ce que vaut son armée (V4-341 ; 1 au réglage simple). */
export const forceDeLEtat = (state: WorldSimState, e: number, pop: number): number => forceDe(pop, state.economie.tresor[e], state.states[e].stabilite) * facteurDeLaLevee(state, e, pop);

/** Les comptes de l'année : qui tient chaque ville, la force et la recette de chaque État, qui est en guerre contre qui. */
function comptes(state: WorldSimState, tp: TravailPolitique, t: TravailGuerres): void {
  const S = state.states.length;
  const g = state.guerres;
  const maitre = state.politique.maitre;
  for (let i = 0; i < t.tient.length; i++) t.tient[i] = !state.sites[i].founded ? -1 : g.occupeePar[i] >= 0 ? g.occupeePar[i] : maitre[i];
  for (let e = 0; e < S; e++) {
    t.force[e] = vivant(state, e) ? forceDeLEtat(state, e, tp.pop[e]) : 0;
    t.recette[e] = tp.pop[e] * state.economie.richesseEtat[e];
  }
  t.nbGuerres.fill(0);
  t.contre.fill(0);
  for (const w of g.enCours) {
    for (const x of camp(w, 0)) {
      t.nbGuerres[x] += 1;
      for (const y of camp(w, 1)) {
        t.contre[x * S + y] = 1;
        t.contre[y * S + x] = 1;
      }
    }
    for (const y of camp(w, 1)) t.nbGuerres[y] += 1;
  }
}

/** Une ville de `L`, ou tenue par `O`, reliée à une ville que tient l'autre camp ? */
function touche(monde: MondeSim, t: TravailGuerres, i: number, autre: number): boolean {
  const voisins = monde.voisins[i];
  for (let v = 0; v < voisins.length; v++) if (t.tient[voisins[v]] === autre) return true;
  return false;
}

/** Les deux États tiennent-ils encore des villes voisines, occupations comprises ? */
function seTouchent(monde: MondeSim, t: TravailGuerres, a: number, b: number): boolean {
  for (let i = 0; i < t.tient.length; i++) if (t.tient[i] === a && touche(monde, t, i, b)) return true;
  return false;
}

/** V4-232 — les morts d'une guerre lointaine, partis de la capitale `c` (−1 : aucune). */
function expedition(state: WorldSimState, c: number): number {
  if (c < 0 || !state.sites[c].founded) return 0;
  const morts = state.population.pop[c] * PERTES_MIN;
  state.population.pop[c] -= morts;
  return morts;
}

/** Une année de guerre : les pertes aux frontières, le score, un siège peut-être, la lassitude. */
function jouer(state: WorldSimState, w: GuerreSim, year: number, graine: number, k: number, monde: MondeSim, tp: TravailPolitique, t: TravailGuerres): void {
  const [a, b] = w.chefs;
  const p = state.population;
  const n = monde.siteIds.length;
  const fa = forceDuCamp(w, 0, t);
  const fb = forceDuCamp(w, 1, t);
  let avantage = fa / Math.max(1e-9, fa + fb) + AVANTAGE_ALEA * gaussDe(graine, k, 0);
  // V3.2-192 : dans la fenêtre de convergence, l'issue penche vers le camp à qui la carte donne les villes de l'autre.
  if (year >= tp.convergence) avantage += ISSUE_ORIENTEE * (gainDeLaCarte(state, monde, tp, t, a, b) - gainDeLaCarte(state, monde, tp, t, b, a));
  w.score += avantage - 0.5;

  // Les pertes : chaque ville frontalière d'un chef perd des gens et de la richesse.
  let mortsA = 0;
  let mortsB = 0;
  for (let i = 0; i < n; i++) {
    const x = t.tient[i];
    if (x !== a && x !== b) continue;
    if (!touche(monde, t, i, x === a ? b : a)) continue;
    const part = PERTES_MIN + PERTES_ECART * tirage(graine, i, 10 + k);
    const morts = p.pop[i] * part;
    p.pop[i] -= morts;
    state.economie.richesse[i] *= 1 - PILLAGE;
    if (x === a) mortsA += morts;
    else mortsB += morts;
  }
  // V4-232 : deux chefs qui ne se touchent plus (une ville de passage a changé de maître) se battent loin de chez eux ;
  // chacun perd les gens partis de sa capitale.
  if (mortsA + mortsB === 0) {
    mortsA = expedition(state, tp.capitale[a]);
    mortsB = expedition(state, tp.capitale[b]);
  }

  if (w.pertes) {
    w.pertes[0] += mortsA;
    w.pertes[1] += mortsB;
  }

  // Le siège : le camp qui mène prend une ville de l'autre (il reprend d'abord les siennes), la moins peuplée d'abord, la capitale en dernier.
  if (Math.abs(w.score) > SIEGE_SEUIL) {
    const L = w.score > 0 ? a : b;
    const O = L === a ? b : a;
    const cand = t.candidates;
    cand.length = 0;
    for (let i = 0; i < n; i++) if (t.tient[i] === O && touche(monde, t, i, L)) cand.push(i);
    const maitre = state.politique.maitre;
    const capO = tp.capitale[O];
    // V3.2-192 : dans la fenêtre de convergence, d'abord une ville que la carte donne au preneur.
    const carte = tp.etatDeLaCarte;
    const fenetre = year >= tp.convergence;
    const due = (i: number) => (fenetre && carte[i] === L ? 1 : 0);
    cand.sort((x, y) => due(y) - due(x) || (maitre[y] === L ? 1 : 0) - (maitre[x] === L ? 1 : 0) || (x === capO ? 1 : 0) - (y === capO ? 1 : 0) || p.pop[x] - p.pop[y] || x - y);
    for (let c = 0; c < cand.length; c++) {
      const i = cand[c];
      const murs = t.murailles[i] === 1 && (state.catastrophes.muraillesAbattuesJusqua[i] ?? -Infinity) < year;
      if (tirage(graine, i, 20 + k) >= (murs ? MURAILLES : 1) * (i === capO ? CAPITALE_TIENT : 1) * effetDe(state, i, "siege")) continue;
      const pos = w.occupees.indexOf(i);
      if (maitre[i] === L) {
        // Une ville reprise : elle n'est plus occupée.
        if (pos >= 0) {
          w.occupees.splice(pos, 1);
          w.prisesEn.splice(pos, 1);
        }
        state.guerres.occupeePar[i] = -1;
        t.tient[i] = L;
      } else {
        state.guerres.occupeePar[i] = L;
        t.tient[i] = L;
        if (pos >= 0) {
          w.prisesEn[pos] = year;
        } else {
          w.occupees.push(i);
          w.prisesEn.push(year);
        }
      }
      w.score -= Math.sign(w.score) * SIEGE_RECUL;
      break;
    }
  }

  w.lassitude[0] += LASSITUDE_AN + (LASSITUDE_PERTES * mortsA) / Math.max(1, tp.pop[a]);
  w.lassitude[1] += LASSITUDE_AN + (LASSITUDE_PERTES * mortsB) / Math.max(1, tp.pop[b]);
}

/** V3.2-192 — la part des villes frontalières de `b` (reliées à une ville de `a`) que la carte donne à `a`. */
function gainDeLaCarte(state: WorldSimState, monde: MondeSim, tp: TravailPolitique, t: TravailGuerres, a: number, b: number): number {
  let frontiere = 0;
  let dues = 0;
  for (let i = 0; i < t.tient.length; i++) {
    if (t.tient[i] !== b || !touche(monde, t, i, a)) continue;
    frontiere += 1;
    if (tp.etatDeLaCarte[i] === a) dues += 1;
  }
  return frontiere === 0 ? 0 : dues / frontiere;
}

/** V3.2-192 — le règlement final ferme une guerre inventée par une paix blanche. */
export function conclurePaix(state: WorldSimState, w: GuerreSim, year: number, monde: MondeSim, tp: TravailPolitique, t: TravailGuerres, emit: Emit): void {
  w.score = 0;
  faireLaPaix(state, w, year, monde, tp, t, emit);
}

/** La plus grande ville que tient encore l'État `e` (−1 : aucune). */
function plusGrandeVille(state: WorldSimState, e: number): number {
  const maitre = state.politique.maitre;
  let best = -1;
  for (let i = 0; i < maitre.length; i++) {
    if (maitre[i] !== e || !state.sites[i].founded) continue;
    if (best < 0 || state.population.pop[i] > state.population.pop[best]) best = i;
  }
  return best;
}

function villesDe(state: WorldSimState, e: number): number {
  const maitre = state.politique.maitre;
  let n = 0;
  for (let i = 0; i < maitre.length; i++) if (maitre[i] === e && state.sites[i].founded) n += 1;
  return n;
}

/**
 * La ville que le vaincu garde quand le vainqueur occupe toutes les siennes :
 * sa capitale, sinon sa plus grande ville occupée ; −1 s'il lui en reste une libre.
 */
function derniereVille(state: WorldSimState, w: GuerreSim, perdant: number, tp: TravailPolitique): number {
  const maitre = state.politique.maitre;
  for (let i = 0; i < maitre.length; i++) {
    if (maitre[i] === perdant && state.sites[i].founded && !w.occupees.includes(i)) return -1;
  }
  const c = tp.capitale[perdant];
  if (c >= 0 && w.occupees.includes(c)) return c;
  let best = -1;
  for (const i of w.occupees) {
    if (maitre[i] === perdant && state.sites[i].founded && (best < 0 || state.population.pop[i] > state.population.pop[best])) best = i;
  }
  return best;
}

/** L'État `e` disparaît (`raison`, et sa cause pour le journal) : ses guerres finissent par sa défaite, ses vassaux sont libres, ses villes libres. */
export function tomber(state: WorldSimState, e: number, year: number, raison: string, cause: Cause, monde: MondeSim, tp: TravailPolitique, t: TravailGuerres, emit: Emit): void {
  const etat = state.states[e];
  if (etat.mort !== null) return;
  etat.founded = false;
  etat.mort = year;
  etat.causeDeMort = raison;
  const g = state.guerres;
  // V3.2-192 : dans la fenêtre de convergence, chaque ville va à son maître de la carte s'il vit, sinon devient libre.
  for (let i = 0; i < state.politique.maitre.length; i++) {
    if (state.politique.maitre[i] !== e) continue;
    const carte = tp.etatDeLaCarte[i];
    changerDeMaitre(state, i, year >= tp.convergence && carte >= 0 && carte !== e && state.states[carte].founded ? carte : -1, year, tp);
  }
  for (let v = 0; v < g.suzerain.length; v++) if (g.suzerain[v] === e) g.suzerain[v] = -1;
  g.suzerain[e] = -1;
  emit({ kind: "state_fall", year, stateId: etat.id, reason: raison }, cause);
  for (const w of [...g.enCours]) {
    if (!g.enCours.includes(w)) continue;
    if (w.chefs[0] === e || w.chefs[1] === e) {
      // Sa guerre finit : l'autre camp l'emporte.
      w.score = w.chefs[0] === e ? -Infinity : Infinity;
      faireLaPaix(state, w, year, monde, tp, t, emit);
    } else {
      w.allies[0] = w.allies[0].filter((x) => x !== e);
      w.allies[1] = w.allies[1].filter((x) => x !== e);
    }
  }
}

/** La paix : les villes occupées rendues ou cédées, le tribut, la vassalité, la rancune ; puis la guerre est écrite. */
function faireLaPaix(state: WorldSimState, w: GuerreSim, year: number, monde: MondeSim, tp: TravailPolitique, t: TravailGuerres, emit: Emit): void {
  const g = state.guerres;
  g.enCours.splice(g.enCours.indexOf(w), 1);
  // V4-42 : deux États peuvent être d'une autre guerre née la même année ; tant qu'elle dure, leur période reste ouverte.
  const encore = (cle: string) => g.enCours.some((x) => !x.imposee && x.debut === w.debut && x.cles.includes(cle));
  if (!w.imposee) for (const cle of w.cles) if (!encore(cle)) prolonger(state, cle, w.debut, year);
  const [a, b] = w.chefs;
  const ids = (es: number[]) => es.map((e) => state.states[e].id);
  const attackers = ids(camp(w, 0));
  const defenders = ids(camp(w, 1));
  const gagnant = Math.abs(w.score) < PAIX_BLANCHE ? -1 : w.score > 0 ? a : b;
  const perdant = gagnant < 0 ? -1 : gagnant === a ? b : a;
  const paixId = eventId("war_end", year, [...attackers, ...defenders].join("+"));
  // V4-231 : la guerre s'écrit plus bas avec ces mêmes camps ; un allié disparu en route n'y est plus, l'identifiant se fixe donc ici.
  const guerreId = eventId("war", w.debut, [...attackers, ...defenders].join("+"));

  // Les villes occupées : rendues (paix blanche, ou occupées par le perdant), gardées par le vainqueur.
  // Un vaincu garde toujours sa capitale si elle est sa dernière ville : il devient vassal plutôt que de disparaître
  // (écart aux lignes directrices, pour tenir « 0 à 3 royaumes disparus » à 300 ans ; les chutes viennent des effondrements).
  const garde = gagnant < 0 ? -1 : derniereVille(state, w, perdant, tp);
  const cedees: number[] = [];
  let capitalePerdue = false;
  let priseDeLaCapitale = "";
  for (let k = 0; k < w.occupees.length; k++) {
    const i = w.occupees[k];
    const occupant = g.occupeePar[i];
    g.occupeePar[i] = -1;
    if (gagnant < 0 || i === garde || occupant !== gagnant || !state.sites[i].founded || state.politique.maitre[i] !== perdant) continue;
    // V3.2-192 : en phase stricte, le traité ne cède que les villes que la carte donne au vainqueur.
    if (!changementPermis(state, i, gagnant, tp)) continue;
    if (tp.capitale[perdant] === i) {
      capitalePerdue = true;
      priseDeLaCapitale = eventId("town_taken", w.prisesEn[k], monde.siteIds[i]);
    }
    // V4-279 : une ville prise sur deux, si elle le touche, va au complice d'un pacte d'attaque.
    const complice = cedees.length % 2 === 1 && gagnant === a ? w.allies[0].find((c) => pacteContre(state, "offence", c, gagnant, perdant) && touche(monde, t, i, c) && changementPermis(state, i, c, tp)) : undefined;
    changerDeMaitre(state, i, complice ?? gagnant, w.prisesEn[k], tp);
    cedees.push(i);
    emit({ kind: "town_taken", year: w.prisesEn[k], siteId: monde.siteIds[i], fromStateId: state.states[perdant].id, toStateId: state.states[complice ?? gagnant].id }, { kind: "guerre", because: [guerreId] });
  }
  w.occupees.length = 0;
  w.prisesEn.length = 0;
  g.dernierePaix[a][b] = year;
  g.dernierePaix[b][a] = year;

  let tribut = false;
  let vassal = false;
  if (gagnant >= 0) {
    // Le tribut : une année de recette du vaincu, dans la monnaie du vainqueur (ses années de recette).
    const tresor = state.economie.tresor;
    tresor[perdant] -= TRIBUT;
    tresor[gagnant] += Math.min(TRIBUT_MAX, (TRIBUT * t.recette[perdant]) / Math.max(1e-9, t.recette[gagnant]));
    tribut = true;
    // La rancune du vaincu.
    const rancunes = g.rancunes[perdant];
    for (const i of cedees) rancunes.push({ contre: gagnant, ville: i, poids: i === tp.capitale[perdant] ? RANCUNE_CAPITALE : RANCUNE_VILLE, source: paixId });
    rancunes.push({ contre: gagnant, ville: -1, poids: RANCUNE_DEFAITE, source: paixId });
    g.defaiteEn[perdant] = year;
    garderRancune(state, perdant, gagnant, year, paixId);
    // Un vassal qui bat son suzerain est libre ; un vaincu qui perd sa capitale ou plus de la moitié de ses villes devient vassal.
    if (g.suzerain[gagnant] === perdant) g.suzerain[gagnant] = -1;
    const restantes = villesDe(state, perdant);
    if (restantes === 0) {
      // Un État de la carte ne disparaît pas (il doit exister au présent, s'il n'est pas libre) : sans ville, il attend que la convergence les lui rende.
      if (peutDisparaitre(state, perdant, tp)) tomber(state, perdant, year, "conquete", { kind: "conquete", because: [paixId] }, monde, tp, t, emit);
    } else {
      if (capitalePerdue) {
        const c = plusGrandeVille(state, perdant);
        const ancienne = tp.capitale[perdant];
        tp.capitale[perdant] = c;
        state.states[perdant].capitales.push([year, monde.siteIds[c]]);
        emit(
          { kind: "capital_moved", year, stateId: state.states[perdant].id, fromSiteId: monde.siteIds[ancienne], toSiteId: monde.siteIds[c] },
          { kind: "capitale_perdue", because: [priseDeLaCapitale] },
        );
      }
      if ((capitalePerdue || cedees.length * 2 > w.villesAuDebut[perdant === a ? 0 : 1]) && g.suzerain[perdant] !== gagnant && g.suzerain[gagnant] !== perdant) {
        g.suzerain[perdant] = gagnant;
        g.vassalDepuis[perdant] = year;
        for (let v = 0; v < g.suzerain.length; v++) {
          if (g.suzerain[v] !== perdant) continue;
          g.suzerain[v] = gagnant;
          g.vassalDepuis[v] = year;
        }
        vassal = true;
      }
    }
  }

  const fin = { winner: gagnant < 0 ? null : gagnant === a ? ("attackers" as const) : ("defenders" as const) };
  if (!w.imposee) {
    emit(
      { kind: "war", year: w.debut, endYear: year, attackers, defenders, name: null, imposed: false },
      causeDeLaGuerre(w),
    );
  }
  // V4-223 : la paix a pour cause la guerre qu'elle clôt (même identifiant que l'événement de guerre, imposée ou non).
  emit(
    { kind: "war_end", year, warYear: w.debut, attackers, defenders, winner: fin.winner, siteIds: cedees.map((i) => monde.siteIds[i]), tribute: tribut, vassal, ...(w.pertes ? { deaths: [Math.round(w.pertes[0]), Math.round(w.pertes[1])] as [number, number] } : {}) },
    { kind: "guerre", because: [guerreId], ...(w.par ? { par: w.par } : {}) },
  );
  // V4-279 : la trêve jurée quand personne n'a gagné, et le rachat des captifs.
  apresLaPaix(state, a, b, gagnant < 0, year, monde.graine, paixId, emit);
}

/** Ouvre une guerre entre les chefs `a` (l'attaquant) et `b`, avec leurs alliés. */
function ouvrir(state: WorldSimState, year: number, a: number, b: number, allies: [number[], number[]], t: TravailGuerres, options: { imposee: boolean; fin: number | null; cause: GuerreSim["cause"]; because: string[]; par?: Decideur; convoitee?: string; pratiques?: string[] }): void {
  const S = state.states.length;
  const w: GuerreSim = {
    chefs: [a, b],
    allies,
    debut: year,
    imposee: options.imposee,
    finImposee: options.fin,
    score: 0,
    lassitude: [0, 0],
    pertes: [0, 0],
    villesAuDebut: [villesDe(state, a), villesDe(state, b)],
    occupees: [],
    prisesEn: [],
    cause: options.cause,
    because: options.because,
    ...(options.par ? { par: options.par } : {}),
    ...(options.convoitee ? { convoitee: options.convoitee } : {}),
    ...(options.pratiques ? { pratiques: options.pratiques } : {}),
    cles: [],
  };
  for (const x of camp(w, 0)) {
    t.nbGuerres[x] += 1;
    for (const y of camp(w, 1)) {
      t.contre[x * S + y] = 1;
      t.contre[y * S + x] = 1;
      if (x === a || y === b) w.cles.push(pairKey(state.states[x].id, state.states[y].id));
    }
  }
  for (const y of camp(w, 1)) t.nbGuerres[y] += 1;
  // Une guerre de la carte a déjà sa période réservée (état de départ) ; une guerre inventée ouvre la sienne.
  if (!w.imposee) for (const cle of w.cles) prolonger(state, cle, year, year + 1);
  state.guerres.enCours.push(w);
}

/** Qui n'est pas venu, et (V4-268) qui en a décidé. */
interface Absent {
  c: number;
  pacte: PacteSim;
  par: { par?: Decideur };
}

/**
 * Les alliés et les vassaux qui suivent un chef dans sa guerre contre `ennemi`.
 * V4-279 : qui a signé un pacte de défense ne suit plus son humeur, mais sa
 * parole : il vient si l'on attaque un signataire (`defend`), et `absents`
 * reçoit celui qui ne vient pas.
 */
function suivre(state: WorldSimState, chef: number, ennemi: number, graine: number, k: number, pris: Set<number>, t: TravailGuerres, defend: boolean, absents: Absent[], monde: MondeSim, tp: TravailPolitique, year: number): number[] {
  const S = state.states.length;
  const g = state.guerres;
  const rel = state.politique.relation;
  const out: number[] = [];
  for (let c = 0; c < S; c++) {
    if (pris.has(c) || !vivant(state, c) || t.nbGuerres[c] >= GUERRES_MAX) continue;
    const vassal = g.suzerain[c] === chef;
    // Un garant vient pour son protégé, un complice contre l'ennemi désigné ; sinon le pacte de défense dit tout.
    const garantie = defend ? pacteEntre(state, "guarantee", chef, c) : undefined;
    const attaque = defend ? undefined : pacteContre(state, "offence", c, chef, ennemi);
    const pacte = (garantie?.membres[0] === chef ? garantie : undefined) ?? attaque ?? defenseDe(state, c);
    if (pacte && !vassal) {
      if ((!defend && pacte !== attaque) || !pacte.membres.includes(chef) || pacte.membres.includes(ennemi) || g.suzerain[c] === ennemi || state.economie.tresor[c] < PAIX_TRESOR) continue;
      // V4-279 (§3.4) : dans une ligue, la caisse est commune et l'on vient toujours.
      // V4-268 : et qui règne sur lui penche vers sa parole, ou vers son intérêt.
      const qui = quiFaceA(state, monde, "betray", c, tp.capitale[c], year, chef, (x) => pacte.membres.includes(x) && x !== c);
      // V4-364 : près du personnage, on ne manque à sa parole que fâché, ou aux abois.
      const absent = qui.decide ? qui.veut(1 - PAROLE_TENUE, 0, [...sourcesDeRancune(state, c, chef), ...faimDe(state, monde, c)]) : tirage(graine, k, 100 + c) >= 1 - (1 - PAROLE_TENUE) * qui.facteur;
      if (!ligueDuPacte(state, pacte.id) && absent) {
        absents.push({ c, pacte, par: qui.signer() });
        continue;
      }
      out.push(c);
      pris.add(c);
      continue;
    }
    const allie = rel[c][chef] > ALLIANCE && rel[c][ennemi] <= ALLIANCE && g.suzerain[c] !== ennemi && tirage(graine, k, 100 + c) < rel[c][chef];
    if (!vassal && !allie) continue;
    out.push(c);
    pris.add(c);
  }
  return out;
}

/** V3.2-191 (troisième partie) — met les tableaux par État à la taille des États, qui grandissent (sécessions). */
export function assurerTailleGuerres(state: WorldSimState, t: TravailGuerres): void {
  const S = state.states.length;
  if (t.force.length === S) return;
  t.force = new Float64Array(S);
  t.nbGuerres = new Int32Array(S);
  t.recette = new Float64Array(S);
  t.contre = new Uint8Array(S * S);
  t.convoitee = new Int32Array(S);
}

export function stepGuerres(state: WorldSimState, year: number, graine: number, monde: MondeSim, tp: TravailPolitique, t: TravailGuerres, emit: Emit): void {
  assurerTailleGuerres(state, t);
  const S = state.states.length;
  const g = state.guerres;
  const pol = state.politique;
  comptes(state, tp, t);

  // 1. Les rancunes s'effacent ; les vassaux versent leur tribut.
  for (let e = 0; e < S; e++) {
    const rancunes = g.rancunes[e];
    if (rancunes.length > 0) {
      const oubli = RANCUNE_OUBLI * oubliDeLaVille(state, monde, tp.capitale[e]);
      let k = 0;
      for (const r of rancunes) {
        r.poids *= 1 - oubli;
        if (r.poids >= RANCUNE_MIN) rancunes[k++] = r;
      }
      rancunes.length = k;
    }
    const s = g.suzerain[e];
    if (s < 0) continue;
    if (!vivant(state, e) || !vivant(state, s)) {
      g.suzerain[e] = -1;
      continue;
    }
    // V4-279 : deux pays sous une seule couronne ne se versent pas de tribut.
    if (uneSeuleCouronne(state, e, s)) continue;
    state.economie.tresor[e] -= TRIBUT_VASSAL;
    state.economie.tresor[s] += Math.min(TRIBUT_MAX, (TRIBUT_VASSAL * t.recette[e]) / Math.max(1e-9, t.recette[s]));
  }

  // 2. Les guerres de la carte commencent à leur date, si leurs camps existent (V3.2-192 y veillera).
  for (const ancre of t.ancres) {
    if (ancre.debut !== year || year < state.startYear) continue;
    const att = ancre.attaquants.filter((e) => vivant(state, e));
    const def = ancre.defenseurs.filter((e) => vivant(state, e));
    if (att.length === 0 || def.length === 0) continue;
    ouvrir(state, year, att[0], def[0], [att.slice(1), def.slice(1)], t, { imposee: true, fin: ancre.fin, cause: null, because: [] });
  }

  // 3. Les guerres en cours se jouent ; un camp las demande la paix.
  for (let k = 0; k < g.enCours.length; ) {
    const w = g.enCours[k];
    if (w.debut === year) {
      k += 1;
      continue;
    }
    jouer(state, w, year, graine, k, monde, tp, t);
    if (!w.imposee) for (const cle of w.cles) prolonger(state, cle, w.debut, year + 1);
    const [a, b] = w.chefs;
    const annees = year - w.debut + 1;
    // V3.2-196 : après le présent, une guerre de la carte qui durait encore finit comme les autres (spec §8).
    const tenue = w.imposee && (w.finImposee !== null || year < state.presentYear);
    const paix = tenue
      ? w.finImposee !== null && year >= w.finImposee
      : demandeLaPaix(w.lassitude[0], state.states[a].stabilite, state.economie.tresor[a], annees) ||
        demandeLaPaix(w.lassitude[1], state.states[b].stabilite, state.economie.tresor[b], annees);
    if (!paix) {
      k += 1;
      continue;
    }
    const avant = g.enCours.length;
    faireLaPaix(state, w, year, monde, tp, t, emit);
    // La paix retire cette guerre (et peut-être d'autres, si un État tombe) : on repart du même rang.
    if (g.enCours.length >= avant) k += 1;
  }

  // 4. Les déclarations : chaque paire d'États voisins en paix, dans l'ordre des indices.
  comptes(state, tp, t);
  // V4-40 : ce que chaque État tire de ses villes, un bit par ressource convoitée.
  const tresors = new Uint8Array(S);
  for (let i = 0; i < pol.maitre.length; i++) if (pol.maitre[i] >= 0 && state.sites[i].founded) tresors[pol.maitre[i]] |= monde.ressources[i] & CONVOITEES;
  t.convoitee.fill(-1);
  for (let i = 0; i < monde.alteree.length; i++) {
    const e = pol.maitre[i];
    if (monde.alteree[i] === 1 && state.sites[i].founded && e >= 0 && t.convoitee[e] < 0) t.convoitee[e] = i;
  }
  for (let a = 0; a < S; a++) {
    if (!vivant(state, a) || t.nbGuerres[a] >= GUERRES_MAX) continue;
    for (let b = a + 1; b < S; b++) {
      if (tp.voisin[a * S + b] === 0 || t.contre[a * S + b] === 1) continue;
      if (!vivant(state, b) || t.nbGuerres[a] >= GUERRES_MAX || t.nbGuerres[b] >= GUERRES_MAX) continue;
      const relation = pol.relation[a][b];
      // V4-279 : deux signataires d'un même pacte ne se déclarent pas la guerre ; au réglage vivant, l'entente chiffrée ne vaut plus que pour qui n'a pas de pacte.
      if (relation > ALLIANCE || lies(state, a, b)) continue;
      const parole = paroleEntre(state, a, b);
      const ra = rancuneContre(state, a, b);
      const rb = rancuneContre(state, b, a);
      const paix = g.dernierePaix[a][b];
      if (paix !== null && year - paix < TREVE_MINIMALE) continue;
      if (paix !== null && year - paix < treveEntre(state, monde, tp.capitale[a], tp.capitale[b]) && Math.max(ra, rb) < RANCUNE_TENACE) continue;
      // Un vassal ne se lève contre son suzerain que si celui-ci vacille, ou s'il est devenu plus stable que lui
      // (troisième partie : la révolte d'un vassal est une guerre) ; le suzerain n'attaque pas son vassal.
      if (g.suzerain[a] === b || g.suzerain[b] === a) {
        const s = g.suzerain[a] === b ? b : a;
        const v = s === a ? b : a;
        if (state.states[s].stabilite > SUZERAIN_FORT && state.states[v].stabilite <= state.states[s].stabilite) continue;
      }
      const disette = (x: number, y: number) => tp.villes[x] > 0 && tp.affamees[x] / tp.villes[x] > DISETTE_PART && tp.affamees[y] === 0;
      // V4-52 : deux trônes de foi différente, dont l'un au moins persécute celle de l'autre.
      const [fa, fb] = [state.religions?.religionDEtat[a] ?? -1, state.religions?.religionDEtat[b] ?? -1];
      const foi = fa >= 0 && fb >= 0 && fa !== fb && (rapportDesFois(state, tp.capitale[a], a, fb) === "persecution" || rapportDesFois(state, tp.capitale[b], b, fa) === "persecution");
      const ab = chanceDeGuerre({ forceA: t.force[a], forceB: t.force[b], rancune: ra, disette: disette(a, b), relation, expansionnisme: 1, convoitise: t.convoitee[b] >= 0 && t.convoitee[a] < 0, ressource: (tresors[b] & ~tresors[a]) !== 0, foi, commerce: interditQuiPrive(state, b, a, year) !== null });
      const ba = chanceDeGuerre({ forceA: t.force[b], forceB: t.force[a], rancune: rb, disette: disette(b, a), relation, expansionnisme: 1, convoitise: t.convoitee[a] >= 0 && t.convoitee[b] < 0, ressource: (tresors[a] & ~tresors[b]) !== 0, foi, commerce: interditQuiPrive(state, a, b, year) !== null });
      const k = a * S + b;
      const u = tirage(graine, k, 0);
      // V3.2-192 : dans la fenêtre, la chance est multipliée par `1 + 2 × gain` (la part des villes frontalières de l'autre
      // que la carte donne à l'attaquant) ; en phase stricte, un État hors carte ne déclare plus de guerre.
      // V4-35 : une capitale qui aime la force déclare plus souvent, une capitale paisible moins.
      // V4-268 : la place que laissent les personnes en place, avant de demander qui elles sont.
      const marge = monde.personnes ? 2 : 1;
      // V4-364 : près du personnage, aucun tirage n'arrête l'affaire avant que quelqu'un ait décidé.
      const pres = duCercle(monde, a) || duCercle(monde, b);
      let cab = ab.chance * facteurDeGuerre(state, tp.capitale[a]) * effetDe(state, tp.capitale[a], "guerre");
      let cba = ba.chance * facteurDeGuerre(state, tp.capitale[b]) * effetDe(state, tp.capitale[b], "guerre");
      // V4-52 : un trésor si creux qu'il ferait demander la paix aussitôt ne paie pas une armée ; depuis la dette (V4-48), ces guerres d'un an se rouvraient sans fin.
      if (state.economie.tresor[a] < PAIX_TRESOR) cab = 0;
      if (state.economie.tresor[b] < PAIX_TRESOR) cba = 0;
      if (year >= tp.convergence) {
        if (u >= marge * (1 + GAIN_GUERRE) * Math.max(cab, cba)) continue;
        cab *= 1 + GAIN_GUERRE * gainDeLaCarte(state, monde, tp, t, a, b);
        cba *= 1 + GAIN_GUERRE * gainDeLaCarte(state, monde, tp, t, b, a);
        if (year >= tp.stricte) {
          if (state.states[a].passe) cab = 0;
          if (state.states[b].passe) cba = 0;
        }
      }
      if (state.diplomatie) {
        // Un pacte n'augmente jamais la chance au-delà de l'attaque promise : le tirage suffit souvent à passer son chemin.
        if (!pres && u >= marge * ATTAQUE_PROMISE * Math.max(cab, cba)) continue;
        if (pacteContre(state, "offence", a, -1, b)) cab *= ATTAQUE_PROMISE;
        if (pacteContre(state, "offence", b, -1, a)) cba *= ATTAQUE_PROMISE;
        if (parole) [cab, cba] = [PARJURE * cab, PARJURE * cba];
        const arbitre = arbitrageDesEglises(state, a, b) * droitCommun(state, a, b);
        [cab, cba] = [arbitre * cab, arbitre * cba];
      }
      if (pres) {
        // Un trône plus grand que les autres inquiète ; d'un vassal et de son suzerain, seul le vassal se lève.
        const menace = monde.personnes!.present!.menace;
        if (duCercle(monde, a)) cab *= menace[b]!;
        if (duCercle(monde, b)) cba *= menace[a]!;
        if (g.suzerain[a] === b) cba = 0;
        if (g.suzerain[b] === a) cab = 0;
        if (Math.max(cab, cba) <= 0 || !seTouchent(monde, t, a, b)) continue;
      } else if (u >= marge * Math.max(cab, cba)) continue;
      // V4-268 : et selon qui la gouverne ; passer outre un pacte est une trahison avant d'être une guerre.
      const quiA = quiFaceA(state, monde, parole ? "betray" : "war", a, tp.capitale[a], year, b, (x) => tp.voisin[a * S + x] === 1);
      const quiB = quiFaceA(state, monde, parole ? "betray" : "war", b, tp.capitale[b], year, a, (x) => tp.voisin[b * S + x] === 1);
      const veutA = quiA.veut(cab, u, pres ? raisonsDeGuerre(state, monde, a, b, year) : undefined);
      const veutB = quiB.veut(cba, u, pres ? raisonsDeGuerre(state, monde, b, a, year) : undefined);
      if (!veutA && !veutB) continue;
      cab *= quiA.facteur;
      cba *= quiB.facteur;
      // V4-40 : pas de guerre sans front, quand un tiers occupe toutes les villes qui se touchaient.
      if (!seTouchent(monde, t, a, b)) continue;
      // Entre un vassal et son suzerain, c'est toujours le vassal qui se lève.
      const aAttaque = g.suzerain[a] === b ? true : g.suzerain[b] === a ? false : veutA === veutB ? cab >= cba : veutA;
      const [att, def, choix] = aAttaque ? [a, b, ab] : [b, a, ba];
      // V4-270 (§1.5) : une hostilité entre deux sociétés qui se scandalisent se dit par ce qui scandalise ; la chance ne change pas.
      const scandale = choix.cause === "hostilite" && state.moeurs?.valeurs ? pratiquesDuScandale(jugementsDeLAnnee(state, monde, tp.capitale[att], year), jugementsDeLAnnee(state, monde, tp.capitale[def], year)) : [];
      const signature = (aAttaque ? quiA : quiB).signer();
      if (parole) {
        const source = rompre(state, parole, att, "perjury", year, [], emit, undefined, signature);
        g.rancunes[def].push({ contre: att, ville: -1, poids: RANCUNE_DE_PARJURE, source });
        garderRancune(state, def, att, year, source);
      }
      const pris = new Set([a, b]);
      const absents: Absent[] = [];
      const alliesAtt = suivre(state, att, def, graine, k, pris, t, false, absents, monde, tp, year);
      const alliesDef = suivre(state, def, att, graine, k + S * S, pris, t, true, absents, monde, tp, year);
      ouvrir(state, year, att, def, [alliesAtt, alliesDef], t, { imposee: false, fin: null, ...signature, cause: scandale.length > 0 ? "scandale" : choix.cause, ...(scandale.length > 0 ? { pratiques: scandale.slice(0, 3) } : {}), because: choix.cause === "rancune" ? sourcesDeRancune(state, att, def) : choix.cause === "commerce" ? [interditQuiPrive(state, def, att, year) ?? ""].filter((id) => id !== "") : [], ...(choix.cause === "convoitise" ? { convoitee: monde.siteIds[t.convoitee[def]] } : {}) });
      for (const { c, pacte, par } of absents) {
        const trahi = pacte.genre === "offence" ? att : def;
        if (!state.diplomatie!.pactes.includes(pacte)) continue;
        const source = rompre(state, pacte, c, "absent", year, [], emit, undefined, par);
        g.rancunes[trahi].push({ contre: c, ville: -1, poids: RANCUNE_ABANDON, source });
        garderRancune(state, trahi, c, year, source);
      }
    }
  }
}

/** Au présent : les guerres inventées toujours en cours sont écrites, sans fin. */
export function finishGuerres(state: WorldSimState, emit: Emit): void {
  for (const w of state.guerres.enCours) {
    if (w.imposee) continue;
    emit(
      {
        kind: "war",
        year: w.debut,
        endYear: null,
        attackers: camp(w, 0).map((e) => state.states[e].id),
        defenders: camp(w, 1).map((e) => state.states[e].id),
        name: null,
        imposed: false,
      },
      causeDeLaGuerre(w),
    );
  }
}
