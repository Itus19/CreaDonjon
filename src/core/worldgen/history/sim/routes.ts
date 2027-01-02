import { tirage } from "./couches";
import { changer, compte, EFFACE, reseau, ROUTE, SENTIER, seRejoignentSans, type Emit } from "./chemins";
import { paieLePoste } from "./coffres";
import { ESSAI_D_UN_CHEMIN, routeDelaissee, type TravailEconomie } from "./economie";
import { pairKey, type RoutesSim, type WorldSimState } from "./etat";
import { foiresInitiales, stepFoires } from "./foires";
import { eventId, type Cause } from "./journal";
import { trafic } from "./mesures";
import type { TravailMigrations } from "./migrations";
import type { MondeSim } from "./monde";
import { liensPossibles } from "../../liens";
import type { AbstractWorld, WorldLink } from "../../world";

/**
 * V4-214 (specs/histoire-du-monde.md §13.2) — Ce que le trafic laisse : un
 * sentier foulé pendant des générations devient une route, une route
 * abandonnée redevient un sentier, puis s'efface quand un de ses bouts est en
 * ruine. Le trafic de l'année n'est jamais gardé, seulement sa moyenne lente.
 */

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
/**
 * V5-18 (§35.7) — là où les routes naissent de l'histoire, une route est ce qui
 * sort de l'ordinaire du pays : deux fois le passage moyen de ses chemins, et
 * jamais moins de `SEUIL_ROUTE`. Un État qui paie ses routes en fait une plus
 * tôt ; celle qu'il délaisse redevient un sentier alors qu'on y passe encore.
 */
const ROUTE_SUR_LA_MOYENNE = 2;
const PART_D_UNE_ROUTE_PAYEE = 0.8;
const PART_D_UNE_ROUTE_DELAISSEE = 0.6;
const PART_D_UNE_ROUTE_PERDUE = 1 / 3;
/**
 * Ce qui passerait là où il n'y a pas de chemin compte pour moitié : un premier
 * chemin se trace dès qu'on a de quoi y passer, un chemin de plus entre deux
 * villes déjà reliées, quand il vaut le détour évité (deux cinquièmes d'une route).
 */
const PART_SANS_CHEMIN = 0.5;
const PART_D_UN_RACCOURCI = 0.4;
/** Jamais deux changements de genre en vingt ans. */
export const REPOS_ANS = 20;
/** Les dernières années avant le présent, où la carte l'emporte (spec §6). */
export const RATTRAPAGE_DE_LA_CARTE = 50;
/** Une guerre explique un chemin perdu, une paix un chemin gagné, si elle date de moins de deux générations. */
const MEMOIRE_DE_GUERRE = 50;


/** Au départ, tout est sentier (V5-18 : rien, là où les routes naissent de l'histoire, sauf le chemin par où chaque ville habitée est venue de son berceau). Dans un monde déjà au présent (instantané écrit avant), les chemins sont ceux de la carte. */
export function routesInitiales(state: WorldSimState, monde: MondeSim): RoutesSim {
  const n = monde.liens.a.length;
  const auPresent = state.year >= state.presentYear;
  if (monde.routesLibres && !auPresent) return { usage: new Array<number>(n).fill(0), genre: cheminsDesBerceaux(state, monde), depuis: new Array<number>(n).fill(state.year - REPOS_ANS), ...foiresInitiales(state) };
  const depuis = state.year - REPOS_ANS;
  return {
    usage: Array.from({ length: n }, (_, l) => (auPresent && monde.liens.route[l] === 1 ? SEUIL_ROUTE_DE_LA_CARTE : auPresent ? SEUIL_SENTIER : 0)),
    genre: Array.from({ length: n }, (_, l) => (auPresent && monde.liens.route[l] === 1 ? ROUTE : SENTIER)),
    depuis: new Array<number>(n).fill(depuis),
    ...foiresInitiales(state),
  };
}

/** V5-18 (§36.5) — chaque ville habitée au départ a son sentier vers la voisine du même peuple par où le plus court chemin mène à leur berceau. */
function cheminsDesBerceaux(state: WorldSimState, monde: MondeSim): number[] {
  const genre = new Array<number>(monde.liens.a.length).fill(EFFACE);
  monde.siteIds.forEach((_, i) => {
    const loin = monde.effortDuBerceau[i];
    if (!state.sites[i].founded || loin <= 0) return;
    let pris = -1;
    let cout = Infinity;
    monde.voisins[i].forEach((j, v) => {
      const l = monde.duDemi[monde.debutLiens[i] + v];
      const c = monde.effortDuBerceau[j] + monde.voisinsEffort[i][v];
      if (l < 0 || !state.sites[j].founded || monde.peuple[j] !== monde.peuple[i] || monde.effortDuBerceau[j] >= loin || c >= cout) return;
      [pris, cout] = [l, c];
    });
    if (pris >= 0) genre[pris] = SENTIER;
  });
  return genre;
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
  if (monde.routesLibres) {
    const essais: [lien: number, usage: number][] = [];
    const n = genre.length;
    let somme = 0;
    let traces = 0;
    for (let l = 0; l < n; l++) {
      if (genre[l] === EFFACE) continue;
      somme += usage[l];
      traces++;
    }
    const seuil = Math.max(SEUIL_ROUTE, (ROUTE_SUR_LA_MOYENNE * somme) / Math.max(1, traces));
    const [delaissee, payee, raccourci] = [PART_D_UNE_ROUTE_DELAISSEE * seuil, PART_D_UNE_ROUTE_PAYEE * seuil, PART_D_UN_RACCOURCI * seuil];
    for (let l = 0; l < n; l++) {
      const g = genre[l];
      if (g === EFFACE) {
        if ((year + l) % ESSAI_D_UN_CHEMIN !== 0 || year - r.depuis[l] < REPOS_ANS || !state.sites[monde.liens.a[l]].founded || !state.sites[monde.liens.b[l]].founded) continue;
        const u = PART_SANS_CHEMIN * trafic(eco.essai[l], passages[demiA[l]] + passages[demiB[l]]);
        if (u > SEUIL_RETRACE || memeMaitre(state, monde, l)) essais.push([l, u]);
        continue;
      }
      const u = usage[l] + (trafic(volume[demiA[l]], passages[demiA[l]] + passages[demiB[l]]) - usage[l]) / LISSAGE;
      usage[l] = u;
      if (g === ROUTE ? u < delaissee : u > payee || (u < SEUIL_SENTIER && (year + l) % 10 === 0)) evoluerLibrement(state, r, year, monde, l, seuil, emit);
    }
    for (const [l, u] of essais) {
      const [a, b] = [monde.liens.a[l], monde.liens.b[l]];
      if (u <= raccourci) {
        const { tete } = (compte(r).relies ??= reseau(monde, genre));
        if (tete(a) === tete(b)) continue;
      }
      usage[l] = u;
      changer(state, year, monde, l, SENTIER, u > SEUIL_RETRACE ? causeDuGain(state, year, monde, l) : { kind: "voisinage" }, emit);
    }
    stepFoires(state, year, monde, eco, migrations, emit);
    return;
  }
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

/** Un État va voir ses villes, même là où personne ne commerce. */
function memeMaitre(state: WorldSimState, monde: MondeSim, l: number): boolean {
  const e = state.politique.maitre[monde.liens.a[l]];
  return e >= 0 && e === state.politique.maitre[monde.liens.b[l]];
}

/** V5-18 — la même règle sans la carte : ce que l'État paie avance la route, ce qu'il délaisse la perd. */
function evoluerLibrement(state: WorldSimState, r: RoutesSim, year: number, monde: MondeSim, l: number, seuil: number, emit: Emit): void {
  if (year - r.depuis[l] < REPOS_ANS) return;
  const u = r.usage[l];
  const [i, j] = [monde.liens.a[l], monde.liens.b[l]];
  if (r.genre[l] === ROUTE) {
    if (u < PART_D_UNE_ROUTE_PERDUE * seuil) changer(state, year, monde, l, SENTIER, causeDeLaPerte(state, year, monde, l), emit);
    else if (routeDelaissee(state, monde, i, j)) changer(state, year, monde, l, SENTIER, { kind: "entretien", because: [] }, emit);
  } else if (u < SEUIL_SENTIER) {
    // Un bout en ruine, ou un autre chemin qui mène au même endroit : l'herbe repousse.
    if ((u < SEUIL_EFFACE && ruineDuLien(state, monde, l) !== null) || (year - r.depuis[l] >= LISSAGE && seRejoignentSans(monde, r, l))) changer(state, year, monde, l, EFFACE, causeDeLaPerte(state, year, monde, l), emit);
  } else {
    const payee = [i, j].every((k) => state.politique.maitre[k] >= 0 && paieLePoste(state, state.politique.maitre[k], "roads") === true);
    if (u > (payee ? PART_D_UNE_ROUTE_PAYEE * seuil : seuil)) changer(state, year, monde, l, ROUTE, causeDuGain(state, year, monde, l), emit);
  }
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

/** V5-18 — les liens du monde tels que l'histoire les laisse : ceux qu'elle a tracés, à leur genre, et ceux qui restent possibles. La mer ne change pas. */
export function liensTraces(world: Pick<AbstractWorld, "links" | "possibleLinks">, monde: MondeSim, state: WorldSimState): Pick<AbstractWorld, "links" | "possibleLinks"> {
  const genres = new Map<string, number>();
  monde.liens.a.forEach((a, l) => genres.set(pairKey(monde.siteIds[a], monde.siteIds[monde.liens.b[l]]), state.routes?.genre[l] ?? EFFACE));
  const links: WorldLink[] = [];
  const possibleLinks: WorldLink[] = [];
  for (const lien of liensPossibles(world)) {
    const genre = lien.kind === "sea" ? null : (genres.get(pairKey(lien.a, lien.b)) ?? EFFACE);
    if (genre === null) links.push(lien);
    else if (genre === EFFACE) possibleLinks.push({ ...lien, kind: "trail" });
    else links.push({ ...lien, kind: genre === ROUTE ? "road" : "trail" });
  }
  return { links, possibleLinks };
}
