import { tirage } from "./couches";
import type { TravailEconomie } from "./economie";
import { pairKey, type RoutesSim, type WorldSimState } from "./etat";
import { foiresInitiales, stepFoires } from "./foires";
import { eventId, type Cause } from "./journal";
import { trafic } from "./mesures";
import type { TravailMigrations } from "./migrations";
import type { MondeSim } from "./monde";
import type { HistoryEvent } from "../simulate";

/**
 * V4-214 (specs/histoire-du-monde.md §13.2) — Ce que le trafic laisse : un
 * sentier foulé pendant des générations devient une route, une route
 * abandonnée redevient un sentier, puis s'efface quand un de ses bouts est en
 * ruine. Le trafic de l'année n'est jamais gardé, seulement sa moyenne lente.
 */

export const EFFACE = 0;
export const SENTIER = 1;
export const ROUTE = 2;

/** L'usage suit le trafic sur une cinquantaine d'années. */
const LISSAGE = 50;
const SEUIL_ROUTE = 1_500;
/** Un lien que la carte donne pour une route le devient deux fois plus tôt. */
const SEUIL_ROUTE_DE_LA_CARTE = 750;
/**
 * Après le présent, un sentier de la carte ne devient une route qu'en grand
 * axe : la carte l'a voulu sentier avec le passage qu'il avait déjà. Sinon un
 * lien sur trois deviendrait une route la première année de jeu. Avant le
 * présent, son usage est tenu juste au-dessous.
 */
const SEUIL_ROUTE_D_UN_SENTIER = 4_500;
const USAGE_TENU = 0.9 * SEUIL_ROUTE_D_UN_SENTIER;
const SEUIL_SENTIER = 150;
const SEUIL_EFFACE = 20;
/** Un chemin effacé se retrace quand on y repasse. */
const SEUIL_RETRACE = 50;
/** Jamais deux changements de genre en vingt ans. */
export const REPOS_ANS = 20;
/** Les dernières années avant le présent, où la carte l'emporte (spec §6). */
export const RATTRAPAGE_DE_LA_CARTE = 50;
/** Une guerre explique un chemin perdu, une paix un chemin gagné, si elle date de moins de deux générations. */
const MEMOIRE_DE_GUERRE = 50;

type Emit = (event: HistoryEvent, cause?: Cause) => void;

/** Au départ, tout est sentier. Dans un monde déjà au présent (instantané écrit avant), les chemins sont ceux de la carte. */
export function routesInitiales(state: WorldSimState, monde: MondeSim): RoutesSim {
  const n = monde.liens.a.length;
  const auPresent = state.year >= state.presentYear;
  const depuis = state.year - REPOS_ANS;
  return {
    usage: Array.from({ length: n }, (_, l) => (auPresent && monde.liens.route[l] === 1 ? SEUIL_ROUTE_DE_LA_CARTE : auPresent ? SEUIL_SENTIER : 0)),
    genre: Array.from({ length: n }, (_, l) => (auPresent && monde.liens.route[l] === 1 ? ROUTE : SENTIER)),
    depuis: new Array<number>(n).fill(depuis),
    ...foiresInitiales(state),
  };
}

/** L'année où la carte impose un chemin que l'histoire n'a pas fait, tirée dans les cinquante dernières. */
function anneeDuRattrapage(state: WorldSimState, l: number, graine: number): number {
  return state.presentYear - 1 - Math.floor(tirage(graine, l, 0) * Math.min(RATTRAPAGE_DE_LA_CARTE, state.presentYear - state.startYear));
}

export function stepRoutes(
  state: WorldSimState,
  year: number,
  /** Graine de la couche, la même chaque année : seule l'année du rattrapage se tire. */
  graine: number,
  monde: MondeSim,
  eco: TravailEconomie,
  migrations: TravailMigrations,
  emit: Emit,
): void {
  const r = state.routes;
  if (r === undefined) return;
  const { route } = monde.liens;
  const demiA = monde.liens.demi[0];
  const demiB = monde.liens.demi[1];
  const { usage, genre } = r;
  const { volume } = eco;
  const { passages } = migrations;
  const avantLePresent = year < state.presentYear;
  const fenetre = avantLePresent && year >= state.presentYear - RATTRAPAGE_DE_LA_CARTE;
  for (let l = 0; l < route.length; l++) {
    const u = usage[l] + (trafic(volume[demiA[l]], passages[demiA[l]] + passages[demiB[l]]) - usage[l]) / LISSAGE;
    usage[l] = u;
    // Le cas courant : rien ne change. Tout le reste est dans `evoluer`, pour que cette boucle reste courte (spec §12.2).
    if (!fenetre) {
      const g = genre[l];
      if (g === ROUTE) {
        if (u >= SEUIL_SENTIER) continue;
      } else if (g === EFFACE) {
        if (u <= SEUIL_RETRACE) continue;
      } else if (u < SEUIL_EFFACE) {
        // Un chemin que personne ne prend n'est regardé que tous les dix ans, chacun son année.
        if ((year + l) % 10 !== 0) continue;
      } else if (u <= SEUIL_ROUTE_DE_LA_CARTE || (avantLePresent && route[l] === 0 && u <= USAGE_TENU)) continue;
    }
    evoluer(state, r, year, graine, monde, l, avantLePresent, fenetre, emit);
  }
  // V4-215 : les foires, sur le même trafic.
  stepFoires(state, year, monde, eco, migrations, emit);
}

/** Un lien au bord de changer de genre, ou dans les dernières années avant le présent. */
function evoluer(state: WorldSimState, r: RoutesSim, year: number, graine: number, monde: MondeSim, l: number, avantLePresent: boolean, fenetre: boolean, emit: Emit): void {
  const { a, b, route, carte } = monde.liens;
  const g = r.genre[l];
  // Avant le présent, un sentier de la carte, ou le chemin d'une ville qu'elle ne connaît pas, reste un sentier.
  const tenu = avantLePresent && route[l] === 0;
  if (tenu && r.usage[l] > USAGE_TENU) r.usage[l] = USAGE_TENU;
  const u = r.usage[l];

  // La carte l'emporte : le chemin qu'elle donne et que l'histoire n'a pas se fait dans les cinquante dernières années.
  if (fenetre && carte[l] === 1) {
    const du = route[l] === 1 ? ROUTE : SENTIER;
    if (g < du && year >= anneeDuRattrapage(state, l, graine) && state.sites[a[l]].founded && state.sites[b[l]].founded) {
      r.usage[l] = Math.max(u, du === ROUTE ? SEUIL_ROUTE_DE_LA_CARTE : SEUIL_RETRACE);
      changer(state, year, monde, l, du, { kind: "reglement", because: [] }, emit);
    }
    // Et ce qu'elle donne ne se perd plus.
    if (g >= du) return;
  }

  if (year - r.depuis[l] < REPOS_ANS) return;
  if (g === ROUTE) {
    if (u < SEUIL_SENTIER) changer(state, year, monde, l, SENTIER, causeDeLaPerte(state, year, monde, l), emit);
  } else if (g === EFFACE) {
    if (u > SEUIL_RETRACE) changer(state, year, monde, l, SENTIER, causeDuGain(state, year, monde, l), emit);
  } else if (u < SEUIL_EFFACE) {
    if (ruineDuLien(state, monde, l) !== null) changer(state, year, monde, l, EFFACE, causeDeLaPerte(state, year, monde, l), emit);
  } else if (!tenu) {
    const seuil = avantLePresent ? SEUIL_ROUTE_DE_LA_CARTE : carte[l] === 1 && route[l] === 0 ? SEUIL_ROUTE_D_UN_SENTIER : SEUIL_ROUTE;
    if (u > seuil) changer(state, year, monde, l, ROUTE, causeDuGain(state, year, monde, l), emit);
  }
}

function changer(state: WorldSimState, year: number, monde: MondeSim, l: number, vers: 0 | 1 | 2, cause: Cause, emit: Emit): void {
  const r = state.routes;
  if (r === undefined) return;
  const gagne = vers > r.genre[l];
  r.genre[l] = vers;
  r.depuis[l] = year;
  const { a, b } = monde.liens;
  const siteIds: [string, string] = [monde.siteIds[a[l]], monde.siteIds[b[l]]];
  const maitres = [state.politique.maitre[a[l]], state.politique.maitre[b[l]]].filter((e) => e >= 0);
  const stateIds = [...new Set(maitres.map((e) => state.states[e].id))];
  if (gagne) emit({ kind: "road_built", year, siteIds, stateIds, to: vers === ROUTE ? "road" : "trail" }, cause);
  else emit({ kind: "road_lost", year, siteIds, stateIds, to: vers === SENTIER ? "trail" : "erased" }, cause);
}

/** Le bout en ruine d'un lien (le plus anciennement déserté), ou `null`. */
function ruineDuLien(state: WorldSimState, monde: MondeSim, l: number): { ville: number; annee: number } | null {
  let pire: { ville: number; annee: number } | null = null;
  for (const i of [monde.liens.a[l], monde.liens.b[l]]) {
    const annee = state.population.ruinee[i];
    if (annee !== null && (pire === null || annee < pire.annee)) pire = { ville: i, annee };
  }
  return pire;
}

/** Les maîtres des deux bouts se sont fait la guerre depuis moins de deux générations. */
function guerreRecente(state: WorldSimState, year: number, monde: MondeSim, l: number): boolean {
  const ea = state.politique.maitre[monde.liens.a[l]];
  const eb = state.politique.maitre[monde.liens.b[l]];
  if (ea < 0 || eb < 0 || ea === eb) return false;
  const periodes = state.busy.get(pairKey(state.states[ea].id, state.states[eb].id)) ?? [];
  return periodes.some(([de, a]) => de <= year && a >= year - MEMOIRE_DE_GUERRE);
}

function causeDuGain(state: WorldSimState, year: number, monde: MondeSim, l: number): Cause {
  return { kind: guerreRecente(state, year, monde, l) ? "paix" : "commerce", because: [] };
}

/** La cause la plus lourde d'un chemin perdu : la ruine d'un bout, la guerre entre les deux, ou le déclin. */
function causeDeLaPerte(state: WorldSimState, year: number, monde: MondeSim, l: number): Cause {
  const ruine = ruineDuLien(state, monde, l);
  if (ruine !== null) return { kind: "ruine", because: [eventId("ruin", ruine.annee, monde.siteIds[ruine.ville])] };
  return { kind: guerreRecente(state, year, monde, l) ? "guerre" : "declin", because: [] };
}
