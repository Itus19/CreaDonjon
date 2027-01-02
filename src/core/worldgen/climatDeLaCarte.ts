import { CELL_WATER, COORD_SCALE, type MapGeometryBlockData } from "../schemas/blocks/mapGeometry";
import { BIOMES, type Biome } from "./biomes";

/**
 * V5-9 (docs/audit/2026-12-30-generation-de-carte.md §4.2) — le climat d'un
 * point quelconque de la carte : la cellule où il tombe, sa température, sa
 * pluie, son altitude, si l'eau la borde, et le vent qui y domine. Ce sont les
 * faits de la carte, gardés à l'import dans le bloc `map_geometry` ; la
 * latitude, l'altitude en mètres, la côte et le vent s'en déduisent (règle 16).
 *
 * Une carte importée avant ce ticket n'a pas ces colonnes : `null`, et le
 * moteur garde le climat de la ville la plus proche.
 */

/** La hauteur d'Azgaar (0 à 100, la terre commence à 20) en mètres. */
export function altitudeDeLaHauteur(h: number, exposant: number): number {
  return h < 20 ? 0 : Math.min(9000, Math.round(Math.pow(h - 18, exposant)));
}

/** Azgaar compte les précipitations par centaines de millimètres : 20 (2 000 mm) et plus, c'est la forêt pluvieuse. */
export const pluieDAzgaar = (prec: number): number => Math.max(0, Math.min(100, Math.round(prec * 5)));
export const temperatureDAzgaar = (temp: number): number => Math.max(-60, Math.min(60, temp));

/** Un vent dominant : à cette latitude, il souffle vers `direction` (degrés, 0 au nord, 90 à l'est). */
export interface VentDominant {
  latitude: number;
  direction: number;
}

/** Les six bandes de vent d'Azgaar jusqu'à 1.162, du nord au sud : 30° de latitude chacune, lues à leur milieu. */
const MILIEUX_DES_BANDES = [75, 45, 15, -15, -45, -75] as const;

/** Les vents d'une carte, du nord au sud, quelle que soit la version d'Azgaar ; `undefined` si elle ne les dit pas. */
export function ventsDAzgaar(brut: unknown): VentDominant[] | undefined {
  if (!Array.isArray(brut) || brut.length === 0) return undefined;
  const vents = brut.flatMap((v: unknown, k): VentDominant[] => {
    const lu = typeof v === "number" ? { latitude: brut.length === 6 ? MILIEUX_DES_BANDES[k] : undefined, direction: v } : (v as Partial<VentDominant> | null);
    if (typeof lu?.latitude !== "number" || typeof lu.direction !== "number" || !Number.isFinite(lu.direction) || Math.abs(lu.latitude) > 90) return [];
    return [{ latitude: lu.latitude, direction: ((Math.round(lu.direction) % 360) + 360) % 360 }];
  });
  // Un vent illisible fausserait toutes les bandes voisines : tout ou rien.
  return vents.length === brut.length ? vents.sort((a, b) => b.latitude - a.latitude) : undefined;
}

/** Le vent dominant d'une latitude : celui de la bande la plus proche. */
export function ventDeLaLatitude(vents: readonly VentDominant[] | undefined, latitude: number): number | null {
  if (!vents || vents.length === 0) return null;
  return vents.reduce((a, b) => (Math.abs(b.latitude - latitude) < Math.abs(a.latitude - latitude) ? b : a)).direction;
}

type Geometrie = Pick<MapGeometryBlockData, "height" | "cells" | "climate">;
/** Un point en coordonnées du bloc (dixièmes d'unité de la carte), comme les villes et les routes. */
export interface PointDeCarte {
  x: number;
  y: number;
}

export interface ClimatDuPoint {
  cellule: number;
  biome: Biome;
  /** Voir `CELL_WATER`. */
  eau: MapGeometryBlockData["cells"]["water"][number];
  /** La forme de `SettlementClimate` : `climateOf` la lit telle quelle. */
  climat: { mean_temp_c: number; precipitation: number; latitude?: number; elevation_m: number; coastal: boolean };
  /** Vers où souffle le vent dominant, en degrés (0 au nord, 90 à l'est) ; `null` si la carte ne le dit pas. */
  vent: number | null;
}

/** La cellule d'un point. Les cellules d'Azgaar sont celles de Voronoï : le centre le plus proche est le bon. */
export function celluleDe(geo: Geometrie, p: PointDeCarte): number {
  const { center } = geo.cells;
  let mieux = -1;
  let d = Infinity;
  for (let c = 0; 2 * c + 1 < center.length; c++) {
    const dd = (center[2 * c] - p.x) ** 2 + (center[2 * c + 1] - p.y) ** 2;
    if (dd < d) [d, mieux] = [dd, c];
  }
  return mieux;
}

/** Une terre dont un sommet touche la mer ou un lac, comme la côte d'Azgaar (`t` = 1). */
function auBordDeLEau(geo: Geometrie, c: number): boolean {
  const { vertices, water } = geo.cells;
  if (water[c] !== CELL_WATER.land) return true;
  const siens = new Set(vertices[c]);
  return vertices.some((boucle, autre) => {
    if (water[autre] === CELL_WATER.land) return false;
    let communs = 0;
    for (const v of boucle) if (siens.has(v) && ++communs === 2) return true;
    return false;
  });
}

/** Le climat d'un point de la carte ; `null` pour une carte sans climat par cellule. */
export function climatDe(geo: Geometrie, point: PointDeCarte): ClimatDuPoint | null {
  return climatDeLaCellule(geo, celluleDe(geo, point), point.y);
}

function climatDeLaCellule(geo: Geometrie, c: number, y: number): ClimatDuPoint | null {
  const { temp, prec, height, biome, water } = geo.cells;
  if (!temp || !prec || !geo.climate || c < 0) return null;
  const { latN, latT, heightExponent, winds } = geo.climate;
  const latitude = latN === undefined || latT === undefined ? undefined : Math.round((latN - (y / COORD_SCALE / geo.height) * latT) * 10) / 10;
  return {
    cellule: c,
    biome: BIOMES[biome[c]],
    eau: water[c],
    climat: {
      mean_temp_c: temp[c],
      precipitation: prec[c],
      ...(latitude === undefined ? {} : { latitude: Math.max(-90, Math.min(90, latitude)) }),
      elevation_m: altitudeDeLaHauteur(height[c], heightExponent),
      coastal: auBordDeLEau(geo, c),
    },
    vent: latitude === undefined ? null : ventDeLaLatitude(winds, latitude),
  };
}

type GeometrieDesRoutes = Geometrie & Pick<MapGeometryBlockData, "kmPerUnit" | "routes" | "sites">;
export interface LienSurLaCarte {
  from: string;
  to: string;
  kind: "road" | "trail" | "sea";
  km: number;
}

const longueur = (points: readonly PointDeCarte[]) => points.reduce((n, p, k) => (k === 0 ? 0 : n + Math.hypot(p.x - points[k - 1].x, p.y - points[k - 1].y)), 0);

/** Un tracé qui s'écarte de plus que cela de la longueur du lien n'est pas le sien. */
const ECART_DE_TRACE = 0.1;
/** Une route passe parfois dans la cellule d'une ville sans toucher son point : on l'accepte jusque-là. */
const ECART_DE_VILLE_KM = 40;

/** Le tracé d'un lien entre deux villes, de `from` à `to`, à défaut la ligne droite. `null` si la carte ne place pas l'une des deux villes. */
export function traceDuLien(geo: GeometrieDesRoutes, lien: LienSurLaCarte): PointDeCarte[] | null {
  const a = geo.sites.find((s) => s.id === lien.from);
  const b = geo.sites.find((s) => s.id === lien.to);
  return a && b ? (traceSurUneRoute(geo, lien) ?? [a, b]) : null;
}

/** Le morceau de la route de la carte qui joint les deux villes d'un lien ; `null` si aucune route de ce genre ne le fait. */
export function traceSurUneRoute(geo: Pick<GeometrieDesRoutes, "kmPerUnit" | "routes" | "sites">, lien: LienSurLaCarte): PointDeCarte[] | null {
  const a = geo.sites.find((s) => s.id === lien.from);
  const b = geo.sites.find((s) => s.id === lien.to);
  if (!a || !b) return null;
  const kmParCran = geo.kmPerUnit / COORD_SCALE;
  let mieux: PointDeCarte[] | null = null;
  let cout = Infinity;
  for (const r of geo.routes) {
    if (r.kind !== lien.kind) continue;
    const points: PointDeCarte[] = [];
    for (let k = 0; k < r.points.length; k += 2) points.push({ x: r.points[k], y: r.points[k + 1] });
    const plusPres = (v: PointDeCarte) => points.reduce((i, p, k) => (Math.hypot(p.x - v.x, p.y - v.y) < Math.hypot(points[i].x - v.x, points[i].y - v.y) ? k : i), 0);
    const [i, j] = [plusPres(a), plusPres(b)];
    if (i === j) continue;
    const ecartVilles = (Math.hypot(points[i].x - a.x, points[i].y - a.y) + Math.hypot(points[j].x - b.x, points[j].y - b.y)) * kmParCran;
    const morceau = i < j ? points.slice(i, j + 1) : points.slice(j, i + 1).reverse();
    const ecartLongueur = Math.abs(longueur(morceau) * kmParCran - lien.km);
    if (ecartVilles > ECART_DE_VILLE_KM || ecartLongueur > Math.max(1, lien.km * ECART_DE_TRACE)) continue;
    if (ecartVilles + ecartLongueur < cout) [cout, mieux] = [ecartVilles + ecartLongueur, morceau];
  }
  return mieux;
}

/** Le pays traversé à partir de `km` (compté depuis `from`), jusqu'à l'étape suivante. */
export interface EtapeDeClimat {
  /** V5-15 : l'endroit de la carte où ce pays commence. */
  point: PointDeCarte;
  km: number;
  biome: Biome;
  climate: ClimatDuPoint["climat"];
}

/** Un point tous les tant de kilomètres : bien moins qu'une cellule. */
const PAS_KM = 5;
/** Le voyage est gardé dans la scène : au plus tant d'étapes par tronçon. */
export const ETAPES_MAX = 12;

/** Deux pays qu'on ne distingue pas en marchant : la suite de l'étape d'avant. */
function semblables(a: EtapeDeClimat, b: EtapeDeClimat): boolean {
  const [x, y] = [a.climate, b.climate];
  return a.biome === b.biome && x.coastal === y.coastal && Math.abs(x.mean_temp_c - y.mean_temp_c) < 1 && Math.abs(x.precipitation - y.precipitation) < 5 && Math.abs(x.elevation_m - y.elevation_m) < 100;
}

/** Un point tous les `PAS_KM` du tracé d'un lien, avec sa distance du départ ; `null` si la carte ne place pas les villes. */
export function pointsDuLien(geo: GeometrieDesRoutes, lien: LienSurLaCarte): { point: PointDeCarte; km: number }[] | null {
  const trace = traceDuLien(geo, lien);
  if (!trace) return null;
  const totale = longueur(trace);
  if (totale === 0) return null;
  const pas = Math.max(1, Math.ceil(lien.km / PAS_KM));
  let segment = 1;
  let avant = 0;
  return Array.from({ length: pas + 1 }, (_, k) => {
    const visee = (totale * k) / pas;
    let l = Math.hypot(trace[segment].x - trace[segment - 1].x, trace[segment].y - trace[segment - 1].y);
    while (segment < trace.length - 1 && avant + l < visee) {
      avant += l;
      segment++;
      l = Math.hypot(trace[segment].x - trace[segment - 1].x, trace[segment].y - trace[segment - 1].y);
    }
    const part = l === 0 ? 0 : Math.min(1, (visee - avant) / l);
    return { point: { x: trace[segment - 1].x + (trace[segment].x - trace[segment - 1].x) * part, y: trace[segment - 1].y + (trace[segment].y - trace[segment - 1].y) * part }, km: Math.round(((lien.km * k) / pas) * 10) / 10 };
  });
}

/** Au plus tant de gués par tronçon. */
const GUES_MAX = 8;

/**
 * V5-15 — où un lien passe une rivière : là où son tracé entre dans les
 * cellules d'un cours d'eau et en ressort, une fois par rivière. Une ville au
 * bord de l'eau ne compte pas : on n'en part pas à gué.
 */
export function guesDuLien(geo: GeometrieDesRoutes & Pick<MapGeometryBlockData, "rivers">, lien: LienSurLaCarte): number[] {
  const points = pointsDuLien(geo, lien);
  if (!points) return [];
  const rivieres = new Map<number, number[]>();
  geo.rivers.forEach((r, k) => r.cells.forEach((c) => rivieres.set(c, [...(rivieres.get(c) ?? []), k])));
  const ici = points.map(({ point }) => rivieres.get(celluleDe(geo, point)) ?? []);
  const gues = new Map<number, number>();
  points.forEach(({ km }, k) => {
    for (const r of ici[k]!) if (!gues.has(r) && !ici[0]!.includes(r) && !ici[ici.length - 1]!.includes(r)) gues.set(r, km);
  });
  return [...new Set(gues.values())].sort((a, b) => a - b).slice(0, GUES_MAX);
}

/**
 * Les climats traversés le long d'un lien, du départ à l'arrivée. Sur terre,
 * une cellule d'eau (le tracé longe une baie) laisse le pays d'avant.
 * `null` : la carte n'a pas de climat par cellule, ou ne place pas les villes.
 */
export function climatsDuLien(geo: GeometrieDesRoutes, lien: LienSurLaCarte): EtapeDeClimat[] | null {
  if (!geo.cells.temp || !geo.cells.prec || !geo.climate) return null;
  const points = pointsDuLien(geo, lien);
  if (!points) return null;
  const etapes: EtapeDeClimat[] = [];
  let derniere = -1;
  for (const { point, km } of points) {
    const c = celluleDe(geo, point);
    if (c === derniere || (lien.kind !== "sea" && geo.cells.water[c] !== CELL_WATER.land)) continue;
    derniere = c;
    const ici = climatDeLaCellule(geo, c, point.y);
    if (!ici) return null;
    const etape: EtapeDeClimat = { point, km: etapes.length === 0 ? 0 : km, biome: ici.biome, climate: ici.climat };
    if (etapes.length === 0 || !semblables(etapes[etapes.length - 1], etape)) etapes.push(etape);
  }
  if (etapes.length === 0) return null;
  // Trop d'étapes : on en garde d'également réparties, la première et la dernière comprises.
  if (etapes.length <= ETAPES_MAX) return etapes;
  return Array.from({ length: ETAPES_MAX }, (_, k) => etapes[Math.round((k * (etapes.length - 1)) / (ETAPES_MAX - 1))]);
}
