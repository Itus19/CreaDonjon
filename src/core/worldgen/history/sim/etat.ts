import type { AbstractWorld } from "../../world";
import { gauss, rngOf } from "./couches";
import type { MondeSim } from "./monde";
import { LENT_ECART_TYPE } from "./climat";

/**
 * V3.2-186 (ADR 0137, spec §4) — L'état du monde simulé, que le pas annuel
 * fait avancer. Pour l'instant : ce que portent les fondations, les règnes et
 * les guerres. Les couches suivantes (V3.2-187 à 191) y ajoutent les
 * régions, les populations, les richesses, la stabilité.
 */

export interface SiteSim {
  id: string;
  stateId: string | null;
  /** Année de fondation prévue (plan des fondations). */
  plannedYear: number;
  founded: boolean;
}

/**
 * V3.2-187 (spec §5.1, §12.2) — le climat. Que des nombres et des tableaux
 * indexés (régions, volcans du monde indexé, `monde.ts`) : l'état se
 * sérialise tel quel.
 */
export interface ClimatSim {
  /** La dernière année tirée : le climat se tire d'avance (§12.7), le pas ne le retire pas. */
  annee: number;
  /** Écart global lent (siècles froids, siècles doux), en °C. */
  lent: number;
  /** Refroidissement volcanique en cours, en °C (négatif), divisé par deux chaque année. */
  volcanique: number;
  /** L'écart global de l'année : lent plus volcanique. */
  global: number;
  /** L'âge froid ou doux en cours (pas encore écrit), ou `null`. */
  ereTon: "froid" | "doux" | null;
  ereDebut: number | null;
  /** Les volcans (indices) entrés en éruption cette année ; la couche récoltes en tire la récolte perdue. */
  eruptionsDeLAnnee: number[];
  /** Par région : écart de température (°C) et de précipitations (fraction de la normale) de l'année. */
  regionTemp: number[];
  regionPrec: number[];
  /** Par région : années de sécheresse qui restent (0 : aucune), et année de début de la sécheresse en cours. */
  secheresseReste: number[];
  secheresseDebut: (number | null)[];
  /** Par région : début et fin de la dernière sécheresse finie (une famine qui la suit en découle encore). */
  secheresseDerniere: (number | null)[];
  secheresseDerniereFin: (number | null)[];
  /** L'écart global de chaque année simulée, dans l'ordre. */
  series: number[];
}

/** Le nombre de termes de perte d'une récolte : froid, sécheresse (et chaleur), pluies, éruption, sauterelles (V3.2-188). */
export const TERMES = 5;
export const TERME_FROID = 0;
export const TERME_SECHERESSE = 1;
export const TERME_PLUIES = 2;
export const TERME_ERUPTION = 3;
export const TERME_SAUTERELLES = 4;

/** V3.2-187 (spec §5.2, §12.2) — la nourriture, par ville et par région (indices du monde indexé). */
export interface RecoltesSim {
  /** Greniers de chaque ville, en bouches-années (au plus 1,5 an de besoin). */
  stock: number[];
  /** Indice de la dernière récolte (1 = année normale). */
  indice: number[];
  /** Manque de l'année après secours, en part du besoin (0 à 1). V3.2-189 en tire les morts. */
  manque: number[];
  /** Années pendant lesquelles une éruption pèse encore sur la récolte, l'année de cette éruption et le volcan (indice). */
  volcan: number[];
  volcanAnnee: (number | null)[];
  volcanSource: number[];
  /** Mémoire courte des termes de perte, `TERMES` par ville : d'où vient le manque. */
  perte: number[];
  /** La famine en cours de chaque ville : début (`null` : aucune) et pire manque. V3.2-189 lit force et durée. */
  famineDebut: (number | null)[];
  famineForce: number[];
  /** La famine en cours de chaque région, qui s'écrira à sa fin. */
  regionFamineDebut: (number | null)[];
  regionFamineAnnee: (number | null)[];
  regionFamineForce: number[];
  regionFamineVilles: number[][];
  /** Poids cumulés des termes de perte des villes affamées, `TERMES` par région. */
  regionFamineCause: number[];
  /** Les événements dont la famine découle (identifiants). */
  regionFamineBecause: string[][];
}

/** V3.2-188 — une épidémie en cours, qui s'écrira quand plus aucune ville ne sera malade. */
export interface EpidemieSim {
  /** La ville d'origine (indice) et l'année de naissance. */
  origine: number;
  debut: number;
  /** La part des malades qui meurent, tirée une fois (0,1 à 0,4). */
  virulence: number;
  /** Les villes touchées (indices), dans l'ordre où elles sont tombées malades. */
  villes: number[];
  /** Les villes malades en ce moment : à zéro, l'épidémie est finie. */
  malades: number;
  /** Les morts, en personnes. */
  morts: number;
  cause: "densite" | "famine" | "guerre";
}

/**
 * V3.2-188 (spec §5.3) — ce que les catastrophes laissent aux autres couches.
 * Les champs « de l'année » sont remis à zéro (ou à 1) au début de la couche :
 * la population (V3.2-189) lit les morts, l'économie (V3.2-190) la richesse
 * perdue et le port abîmé, les récoltes le malus. La couche ne touche jamais à
 * la population elle-même : une seule couche applique les morts.
 */
export interface CatastrophesSim {
  /** Part de la population morte cette année (0 à 1), toutes catastrophes cumulées. */
  mortsDeLAnnee: number[];
  /** Part de la richesse perdue cette année (0 à 1). */
  perteRichesse: number[];
  /** Ce qui reste de la récolte de l'année (1 : rien de perdu ; 0,3 : sauterelles). */
  malusRecolte: number[];
  /** Années jusqu'auxquelles (incluse) le port est abîmé, les murailles abattues, la ville malade ou immunisée ; `null` : jamais. */
  portAbimeJusqua: (number | null)[];
  muraillesAbattuesJusqua: (number | null)[];
  maladeJusqua: (number | null)[];
  immuniseJusqua: (number | null)[];
  /** L'épidémie (indice dans `epidemies`) dont la ville est malade, −1 sinon. */
  epidemieDe: number[];
  epidemies: EpidemieSim[];
  /** L'écart de pluie de chaque région l'année d'avant (les sauterelles suivent une année pluvieuse). */
  precPrecedente: number[];
}

/**
 * V3.2-188 (spec §12.2) — la mémoire d'une ville : ses huit fléaux les plus
 * graves, `[année, genre, force]`, que le tamis, le wiki et la carte à une
 * date liront sans relire le journal.
 */
export type Fleau = [number, string, number];

export const FLEAUX_GARDES = 8;

export function retenirFleau(memoire: Fleau[], fleau: Fleau): void {
  if (memoire.length >= FLEAUX_GARDES && (memoire[memoire.length - 1]?.[2] ?? 0) >= fleau[2]) return;
  memoire.push(fleau);
  memoire.sort((a, b) => b[2] - a[2] || a[0] - b[0]);
  if (memoire.length > FLEAUX_GARDES) memoire.length = FLEAUX_GARDES;
}

export interface StateSim {
  id: string;
  capitalSiteId: string;
  plannedYear: number;
  founded: boolean;
  /** Numéro du règne en cours (1 pour le premier). */
  reignOrdinal: number;
  /** Année où le règne en cours finit ; `null` tant qu'elle n'est pas tirée. */
  reignEnd: number | null;
}

export interface WorldSimState {
  /** La prochaine année à simuler ; égale au présent à la fin. */
  year: number;
  startYear: number;
  presentYear: number;
  sites: SiteSim[];
  states: StateSim[];
  /** Périodes de guerre par paire d'États (clé `a|b`, a < b), bornes incluses. */
  busy: Map<string, Array<[number, number]>>;
  climat: ClimatSim;
  recoltes: RecoltesSim;
  catastrophes: CatastrophesSim;
  /** V3.2-188 — les huit fléaux les plus graves de chaque ville (indice). */
  fleaux: Fleau[][];
}

/** Les greniers de départ : une demi-année de besoin. */
const STOCK_DE_DEPART = 0.5;

/** Les capitales naissent dans les premiers 15 % de la période. */
const CAPITAL_WINDOW = 0.15;

export function pairKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

export function reserve(state: WorldSimState, a: string, b: string, from: number, to: number): void {
  const key = pairKey(a, b);
  state.busy.set(key, [...(state.busy.get(key) ?? []), [from, to]]);
}

export function overlaps(state: WorldSimState, key: string, from: number, to: number): boolean {
  return (state.busy.get(key) ?? []).some(([f, t]) => from <= t && to >= f);
}

/**
 * L'état de départ, avec le plan des fondations : chaque État naît avec sa
 * capitale tôt, avant sa première guerre imposée ; les autres villes après
 * leur capitale, les plus peuplées d'abord, toutes avant le présent. Les
 * colons de V3.2-189 remplaceront ce plan.
 */
export function initialState(world: AbstractWorld, years: number, monde: MondeSim): WorldSimState {
  const presentYear = world.presentYear;
  const startYear = presentYear - years;
  const rng = rngOf(world.seed, "fondations", "plan");
  const imposed = world.anchors.filter((a) => a.startYear >= startYear);

  const states: StateSim[] = world.states.map((s) => {
    let year = startYear + rng.nextInt(Math.max(1, Math.floor(years * CAPITAL_WINDOW)));
    for (const war of imposed) {
      if (war.attackers.includes(s.id) || war.defenders.includes(s.id)) year = Math.min(year, war.startYear - 1);
    }
    return { id: s.id, capitalSiteId: s.capitalSiteId, plannedYear: Math.max(startYear, year), founded: false, reignOrdinal: 1, reignEnd: null };
  });
  const stateYear = new Map(states.map((s) => [s.id, s.plannedYear]));
  const capitals = new Map(states.map((s) => [s.capitalSiteId, s.plannedYear]));

  const others = world.sites
    .filter((s) => !capitals.has(s.id))
    .sort((a, b) => b.settlement.population - a.settlement.population || a.id.localeCompare(b.id));
  const planned = new Map<string, number>();
  others.forEach((site, rank) => {
    const earliest = site.stateId === null ? startYear : (stateYear.get(site.stateId) ?? startYear) + 1;
    const latest = presentYear - 1;
    const span = Math.max(0, latest - earliest);
    const base = earliest + Math.floor((span * 0.8 * rank) / Math.max(1, others.length));
    const year = Math.min(latest, base + rng.nextInt(Math.floor(span * 0.2) + 1));
    planned.set(site.id, Math.max(earliest, year));
  });

  const siteById = new Map(world.sites.map((s) => [s.id, s]));
  const state: WorldSimState = {
    year: startYear,
    startYear,
    presentYear,
    states,
    // Les villes dans l'ordre de leurs indices (identifiants triés, spec §12.2).
    sites: monde.siteIds.map((id) => {
      const s = siteById.get(id);
      return { id, stateId: s?.stateId ?? null, plannedYear: capitals.get(id) ?? planned.get(id) ?? startYear, founded: false };
    }),
    busy: new Map(),
    climat: climatDeDepart(world, startYear, monde),
    recoltes: recoltesDeDepart(monde),
    catastrophes: catastrophesDeDepart(monde),
    fleaux: monde.siteIds.map(() => []),
  };
  for (const war of imposed) {
    for (const a of war.attackers) for (const d of war.defenders) reserve(state, a, d, war.startYear, war.endYear ?? presentYear);
  }
  return state;
}

function climatDeDepart(world: AbstractWorld, startYear: number, monde: MondeSim): ClimatSim {
  const regions = monde.regionIds.length;
  // L'écart lent part de sa loi d'équilibre, pas de zéro : sinon le premier siècle serait toujours neutre.
  const lent = LENT_ECART_TYPE * gauss(rngOf(world.seed, "climat", "plan"));
  return {
    annee: startYear - 1,
    lent,
    volcanique: 0,
    global: lent,
    ereTon: null,
    ereDebut: null,
    eruptionsDeLAnnee: [],
    regionTemp: new Array<number>(regions).fill(0),
    regionPrec: new Array<number>(regions).fill(0),
    secheresseReste: new Array<number>(regions).fill(0),
    secheresseDebut: new Array<number | null>(regions).fill(null),
    secheresseDerniere: new Array<number | null>(regions).fill(null),
    secheresseDerniereFin: new Array<number | null>(regions).fill(null),
    series: [],
  };
}

function recoltesDeDepart(monde: MondeSim): RecoltesSim {
  const n = monde.siteIds.length;
  const regions = monde.regionIds.length;
  return {
    stock: Array.from(monde.besoin, (b) => STOCK_DE_DEPART * b),
    indice: new Array<number>(n).fill(1),
    manque: new Array<number>(n).fill(0),
    volcan: new Array<number>(n).fill(0),
    volcanAnnee: new Array<number | null>(n).fill(null),
    volcanSource: new Array<number>(n).fill(-1),
    perte: new Array<number>(n * TERMES).fill(0),
    famineDebut: new Array<number | null>(n).fill(null),
    famineForce: new Array<number>(n).fill(0),
    regionFamineDebut: new Array<number | null>(regions).fill(null),
    regionFamineAnnee: new Array<number | null>(regions).fill(null),
    regionFamineForce: new Array<number>(regions).fill(0),
    regionFamineVilles: Array.from({ length: regions }, () => []),
    regionFamineCause: new Array<number>(regions * TERMES).fill(0),
    regionFamineBecause: Array.from({ length: regions }, () => []),
  };
}

function catastrophesDeDepart(monde: MondeSim): CatastrophesSim {
  const n = monde.siteIds.length;
  return {
    mortsDeLAnnee: new Array<number>(n).fill(0),
    perteRichesse: new Array<number>(n).fill(0),
    malusRecolte: new Array<number>(n).fill(1),
    portAbimeJusqua: new Array<number | null>(n).fill(null),
    muraillesAbattuesJusqua: new Array<number | null>(n).fill(null),
    maladeJusqua: new Array<number | null>(n).fill(null),
    immuniseJusqua: new Array<number | null>(n).fill(null),
    epidemieDe: new Array<number>(n).fill(-1),
    epidemies: [],
    precPrecedente: new Array<number>(monde.regionIds.length).fill(0),
  };
}
