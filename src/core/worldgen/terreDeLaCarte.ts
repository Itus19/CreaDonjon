import { CELL_WATER, COORD_SCALE, type MapGeometryBlockData } from "../schemas/blocks/mapGeometry";
import { TERRAIN_RULES, terrainOfCell, type Pace, type TravelTerrain } from "../voyage/terrain";
import { BIOMES } from "./biomes";
import { altitudeDeLaHauteur, type PointDeCarte } from "./climatDeLaCarte";
import { accueilDe, ACCUEIL_DE_LA_BONNE_TERRE, lieuDe, metiersDe, type Lieu, type TerreDuSite } from "./milieu";
import type { AbstractWorld } from "./world";

/**
 * V5-17 (specs/histoire-du-monde.md §35.3, §35.4, §35.6 ; ADR 0227) — la terre
 * lue sur la géométrie de la carte : les champs de chaque cellule (pente, eau,
 * côte), combien de gens elle nourrit, l'effort d'un pas d'une cellule à
 * l'autre, et le pays de chaque emplacement de ville.
 *
 * Calculé à la création d'un monde et à l'ouverture d'une contrée, jamais par
 * la simulation : elle ne reçoit que le résumé (`land`).
 */
type Geometrie = Pick<MapGeometryBlockData, "height" | "kmPerUnit" | "vertices" | "cells" | "climate" | "rivers">;

export interface TerreDeLaCarte {
  /** 1 : une cellule de terre. */
  terre: Uint8Array;
  altitude: Float64Array;
  /** Les centres, en km. */
  x: Float64Array;
  y: Float64Array;
  /** En km². */
  aire: Float64Array;
  voisines: readonly (readonly number[])[];
  terrain: readonly TravelTerrain[];
  /** Ce que `fertiliteDe` et `accueilDe` lisent ; `cotiere` : une voisine est la mer. */
  lieux: readonly (Lieu & { relief: number; eauVoisine: boolean; marais: boolean })[];
  /** En personnes par km² ; 0 sur l'eau. */
  accueil: Float64Array;
}

/** Les cellules qui se touchent par une arête : deux sommets communs, comme la côte d'Azgaar. */
function voisinesDe(contours: readonly (readonly number[])[], sommets: number): number[][] {
  const parArete = new Map<number, number>();
  const out: number[][] = contours.map(() => []);
  contours.forEach((boucle, c) =>
    boucle.forEach((v, k) => {
      const w = boucle[(k + 1) % boucle.length]!;
      const cle = Math.min(v, w) * sommets + Math.max(v, w);
      const autre = parArete.get(cle);
      if (autre === undefined) parArete.set(cle, c);
      else if (autre !== c && !out[c]!.includes(autre)) {
        out[c]!.push(autre);
        out[autre]!.push(c);
      }
    })
  );
  return out;
}

/** La terre de chaque cellule ; `null` pour une carte sans climat par cellule (importée avant V5-9). */
export function terreDeLaCarte(geo: Geometrie): TerreDeLaCarte | null {
  const { temp, prec, height, biome, water, center, vertices } = geo.cells;
  const { climate } = geo;
  if (!temp || !prec || !climate) return null;
  const km = geo.kmPerUnit / COORD_SCALE;
  const n = height.length;
  const terre = Uint8Array.from(water, (w) => (w === CELL_WATER.land ? 1 : 0));
  const altitude = Float64Array.from(height, (h) => altitudeDeLaHauteur(h, climate.heightExponent));
  const x = Float64Array.from({ length: n }, (_, c) => center[2 * c]! * km);
  const y = Float64Array.from({ length: n }, (_, c) => center[2 * c + 1]! * km);
  const aire = Float64Array.from(vertices, (boucle) => {
    let s = 0;
    boucle.forEach((v, k) => {
      const w = boucle[(k + 1) % boucle.length]!;
      s += geo.vertices[2 * v]! * geo.vertices[2 * w + 1]! - geo.vertices[2 * w]! * geo.vertices[2 * v + 1]!;
    });
    return (Math.abs(s) / 2) * km * km;
  });
  const voisines = voisinesDe(vertices, geo.vertices.length / 2);
  const fleuve = new Uint8Array(n);
  for (const r of geo.rivers) for (const c of r.cells) fleuve[c] = 1;
  const lieux = voisines.map((autour, c) => {
    let pentes = 0;
    let deTerre = 0;
    for (const v of autour) {
      if (!terre[v]) continue;
      pentes += Math.abs(altitude[c]! - altitude[v]!) / Math.max(1, Math.hypot(x[c]! - x[v]!, y[c]! - y[v]!));
      deTerre++;
    }
    const b = BIOMES[biome[c]!]!;
    return {
      biome: b,
      T: temp[c]!,
      P: prec[c]!,
      altitude: altitude[c]!,
      riviere: fleuve[c] === 1,
      cotiere: autour.some((v) => water[v] === CELL_WATER.sea),
      relief: deTerre === 0 ? 0 : Math.round((10 * pentes) / deTerre) / 10,
      eauVoisine: autour.some((v) => fleuve[v] === 1 || water[v] === CELL_WATER.lake),
      marais: b === "wetland",
    };
  });
  return {
    terre,
    altitude,
    x,
    y,
    aire,
    voisines,
    terrain: height.map((h, c) => terrainOfCell(BIOMES[biome[c]!]!, h)),
    lieux,
    accueil: Float64Array.from(lieux, (l, c) => (terre[c] ? accueilDe(l) : 0)),
  };
}

// ——— L'effort ———

/** Ce que coûte un kilomètre à chaque allure : le SRD permet d'aller vite, au pas, ou seulement lentement. */
const COUT_DE_L_ALLURE: Readonly<Record<Pace, number>> = { fast: 0.75, normal: 1, slow: 1.5 };
/** Ce que coûte de marcher sans chemin (choix maison). */
const HORS_PISTE: Readonly<Record<TravelTerrain, number>> = { grassland: 1, coastal: 1, hill: 1.2, desert: 1.3, forest: 1.5, arctic: 1.6, mountain: 1.6, swamp: 1.8 };
/** Tant de mètres de dénivelé coûtent un kilomètre (règle de Naismith). */
const METRES_PAR_KM = 120;
/** Passer une rivière, en kilomètres. */
const EFFORT_D_UN_GUE = 4;

const coutDuTerrain = (t: TravelTerrain): number => COUT_DE_L_ALLURE[TERRAIN_RULES[t].maxPace] * HORS_PISTE[t];

/** L'effort d'un pas entre deux cellules de terre voisines, en kilomètres d'effort (§35.6). */
export function effortDuPas(t: TerreDeLaCarte, de: number, vers: number): number {
  const distance = Math.hypot(t.x[de]! - t.x[vers]!, t.y[de]! - t.y[vers]!);
  const allure = (coutDuTerrain(t.terrain[de]!) + coutDuTerrain(t.terrain[vers]!)) / 2;
  const gue = t.lieux[vers]!.riviere && !t.lieux[de]!.riviere ? EFFORT_D_UN_GUE : 0;
  return distance * allure + Math.abs(t.altitude[de]! - t.altitude[vers]!) / METRES_PAR_KM + gue;
}

export interface Pays {
  /** Par cellule, le rang de la source qui l'atteint au moindre effort ; −1 : aucune (l'eau, une île sans source). */
  source: Int32Array;
  effort: Float64Array;
  /** La cellule d'où l'on vient, en remontant vers la source ; −1 à la source. */
  avant: Int32Array;
}

/**
 * Le pays de chaque source : une seule propagation au moindre effort, depuis
 * toutes les cellules données à la fois. À effort égal, la première source ; deux
 * sources dans une même cellule : la première la tient.
 */
export function partagerLesPays(t: TerreDeLaCarte, sources: readonly number[]): Pays {
  return propager(t, sources, (c) => t.terre[c] === 1, (de, vers) => effortDuPas(t, de, vers));
}

function propager(t: TerreDeLaCarte, sources: readonly number[], passe: (c: number) => boolean, pas: (de: number, vers: number) => number): Pays {
  const n = t.terre.length;
  const source = new Int32Array(n).fill(-1);
  const effort = new Float64Array(n).fill(Infinity);
  const avant = new Int32Array(n).fill(-1);
  const tas = new Tas();
  sources.forEach((c, k) => {
    if (!t.terre[c] || source[c] !== -1) return;
    source[c] = k;
    effort[c] = 0;
    tas.poser(0, c);
  });
  for (let c = tas.prendre(); c !== null; c = tas.prendre()) {
    if (c.cle > effort[c.cellule]!) continue;
    for (const v of t.voisines[c.cellule]!) {
      if (!passe(v)) continue;
      const e = c.cle + pas(c.cellule, v);
      if (e >= effort[v]!) continue;
      effort[v] = e;
      source[v] = source[c.cellule]!;
      avant[v] = c.cellule;
      tas.poser(e, v);
    }
  }
  return { source, effort, avant };
}

/** Un tas binaire : la plus petite clé d'abord ; à clé égale, le plus petit numéro de cellule. */
class Tas {
  private readonly cles: number[] = [];
  private readonly cellules: number[] = [];
  private avant(a: number, b: number): boolean {
    return this.cles[a]! < this.cles[b]! || (this.cles[a] === this.cles[b] && this.cellules[a]! < this.cellules[b]!);
  }
  private echanger(a: number, b: number): void {
    [this.cles[a], this.cles[b]] = [this.cles[b]!, this.cles[a]!];
    [this.cellules[a], this.cellules[b]] = [this.cellules[b]!, this.cellules[a]!];
  }
  poser(cle: number, cellule: number): void {
    this.cles.push(cle);
    let i = this.cellules.push(cellule) - 1;
    for (let p = (i - 1) >> 1; i > 0 && this.avant(i, p); p = (i - 1) >> 1) {
      this.echanger(i, p);
      i = p;
    }
  }
  prendre(): { cle: number; cellule: number } | null {
    const dernier = this.cles.length - 1;
    if (dernier < 0) return null;
    this.echanger(0, dernier);
    const pris = { cle: this.cles.pop()!, cellule: this.cellules.pop()! };
    for (let i = 0; ; ) {
      let m = i;
      for (const e of [2 * i + 1, 2 * i + 2]) if (e < dernier && this.avant(e, m)) m = e;
      if (m === i) return pris;
      this.echanger(i, m);
      i = m;
    }
  }
}

// ——— Le terroir ———

/** À cet effort de la ville, une terre compte pour moitié. */
const EFFORT_DE_LA_VILLE = 45;

/** Ce que chaque cellule apporte à la ville de son pays, en personnes nourries. */
export const apportDeLaCellule = (t: TerreDeLaCarte, p: Pays, c: number): number => (p.source[c]! < 0 ? 0 : (t.accueil[c]! * t.aire[c]!) / (1 + (p.effort[c]! / EFFORT_DE_LA_VILLE) ** 2));

/** Le terroir de chaque source : la somme de ce que son pays lui apporte. */
export function terroirsDe(t: TerreDeLaCarte, p: Pays, combien: number): Float64Array {
  const out = new Float64Array(combien);
  for (let c = 0; c < t.terre.length; c++) if (p.source[c]! >= 0) out[p.source[c]!]! += apportDeLaCellule(t, p, c);
  return out;
}

/** La cellule de terre où se tient une ville : un port posé sur le rivage reste dans la sienne. −1 sans terre. */
function celluleDeTerre(geo: MapGeometryBlockData, p: PointDeCarte): number {
  const { center, water } = geo.cells;
  let mieux = -1;
  let d = Infinity;
  water.forEach((w, c) => {
    const dd = (center[2 * c]! - p.x) ** 2 + (center[2 * c + 1]! - p.y) ** 2;
    if (w === CELL_WATER.land && dd < d) [d, mieux] = [dd, c];
  });
  return mieux;
}

/**
 * Le monde abstrait avec la terre de chacun de ses emplacements (`land`), et
 * les métiers de ses villes d'après elle. `geo.sites` place les villes et les
 * emplacements libres. Le monde tel quel si la carte n'a pas de climat par
 * cellule, ou ne place pas tout le monde.
 */
export function avecSaTerre(world: AbstractWorld, geo: MapGeometryBlockData): AbstractWorld {
  const t = terreDeLaCarte(geo);
  const places = new Map(geo.sites.map((s) => [s.id, s]));
  const tous = [...world.sites, ...(world.freeSites ?? [])];
  if (t === null || tous.some((s) => !places.has(s.id))) return world;
  const cellules = tous.map((s) => celluleDeTerre(geo, places.get(s.id)!));
  if (cellules.includes(-1)) return world;
  const terroirs = terroirsDe(t, partagerLesPays(t, cellules), tous.length);
  const terres = new Map(
    tous.map((s, k): [string, TerreDuSite] => {
      const { relief, eauVoisine, marais } = t.lieux[cellules[k]!]!;
      return [s.id, { relief, eauVoisine, marais, terroir: Math.round(terroirs[k]!) }];
    })
  );
  return {
    ...world,
    sites: world.sites.map((s) => {
      const land = terres.get(s.id)!;
      const { settlement } = s;
      const port = settlement.townFeatures?.port === true;
      const lieu = lieuDe({ biome: settlement.biome, climate: settlement.climate, river: s.river, port, land });
      return { ...s, land, settlement: { ...settlement, trades: metiersDe(lieu, settlement.resources ?? [], settlement.population, port) } };
    }),
    ...(world.freeSites ? { freeSites: world.freeSites.map((f) => ({ ...f, land: terres.get(f.id)! })) } : {}),
  };
}

// ——— Nos emplacements (V5-68, §35.11) ———

/** L'écart de base entre deux emplacements sur la meilleure terre, et le plus grand, en km. */
const ECART_MIN = 45;
const ECART_MAX = 160;
/** Sous tant de personnes par km², personne ne s'installe. */
const ACCUEIL_MIN = 1;

/** Un havre : une cellule de terre qui ne touche la mer que par un ou deux côtés (une baie, pas un cap). */
function estUnHavre(t: TerreDeLaCarte, geo: Geometrie, c: number): boolean {
  const mer = t.voisines[c]!.filter((v) => geo.cells.water[v] === CELL_WATER.sea).length;
  return mer === 1 || mer === 2;
}

/** Ce qu'une cellule promet à qui cherche où bâtir : sa terre, et les atouts du fleuve, du confluent et du havre. */
function attraitsDe(t: TerreDeLaCarte, geo: Geometrie): Float64Array {
  const rivieres = new Uint8Array(t.terre.length);
  for (const r of geo.rivers) for (const c of new Set(r.cells)) rivieres[c] = Math.min(2, rivieres[c]! + 1);
  return Float64Array.from(t.accueil, (a, c) => a * (1 + (rivieres[c]! >= 1 ? 0.25 : 0) + (rivieres[c]! >= 2 ? 0.25 : 0) + (estUnHavre(t, geo, c) ? 0.35 : t.lieux[c]!.cotiere ? 0.1 : 0)));
}

export interface Emplacement {
  cellule: number;
  port: boolean;
  /** Ce que sa cellule promet : l'ordre du tirage, et le choix des berceaux. */
  attrait: number;
}

/**
 * Les emplacements où une ville peut naître, tirés de la terre seule : la
 * cellule la plus attirante d'abord, loin des déjà prises ; une bonne terre
 * porte des villes serrées, une steppe des villes lointaines. Aucun hasard. Une
 * terre entourée d'eau a toujours un port, s'il s'y trouve une côte.
 */
export function emplacementsDe(t: TerreDeLaCarte, geo: Geometrie): Emplacement[] {
  const attrait = attraitsDe(t, geo);
  const candidats = [...t.terre.keys()].filter((c) => t.terre[c] && t.lieux[c]!.biome !== "glacier" && t.accueil[c]! >= ACCUEIL_MIN).sort((a, b) => attrait[b]! - attrait[a]! || a - b);
  const pris: Emplacement[] = [];
  for (const c of candidats) {
    const ecart = Math.min(ECART_MAX, ECART_MIN * Math.sqrt(ACCUEIL_DE_LA_BONNE_TERRE / t.accueil[c]!));
    if (pris.some((p) => Math.hypot(t.x[p.cellule]! - t.x[c]!, t.y[p.cellule]! - t.y[c]!) < ecart)) continue;
    pris.push({ cellule: c, port: estUnHavre(t, geo, c), attrait: attrait[c]! });
  }
  const ile = ilesDe(t);
  const avecPort = new Set(pris.filter((p) => p.port).map((p) => ile[p.cellule]!));
  for (const p of pris) {
    if (avecPort.has(ile[p.cellule]!) || !t.lieux[p.cellule]!.cotiere) continue;
    p.port = true;
    avecPort.add(ile[p.cellule]!);
  }
  return pris;
}

/** Le numéro de la terre d'un seul tenant dont chaque cellule fait partie ; −1 sur l'eau. */
function ilesDe(t: TerreDeLaCarte): Int32Array {
  const ile = new Int32Array(t.terre.length).fill(-1);
  for (let c = 0; c < ile.length; c++) {
    if (!t.terre[c] || ile[c] !== -1) continue;
    ile[c] = c;
    const file = [c];
    for (let d = file.pop(); d !== undefined; d = file.pop()) for (const v of t.voisines[d]!) if (t.terre[v] && ile[v] === -1) [ile[v], file[file.length]] = [c, v];
  }
  return ile;
}

// ——— Les berceaux (V5-81, §36.2) ———

const EMPLACEMENTS_PAR_PEUPLE = 60;
const PEUPLES_MIN = 4;
const PEUPLES_MAX = 16;
/** Au-delà de cette distance, deux berceaux ne se gênent plus. */
const LOIN_D_UN_BERCEAU = 1_500;
/** Un kilomètre de mer coûte autant que quatre : on traverse un détroit, on longe un océan. */
const COUT_DE_LA_MER = 4;

/**
 * Les emplacements (leurs rangs) où naissent les peuples : le plus attirant,
 * puis chaque fois celui qui allie une bonne terre et l'éloignement des autres.
 * Aucun hasard. `places` : dans l'ordre de `emplacementsDe`.
 */
export function berceauxDe(t: TerreDeLaCarte, places: readonly Emplacement[]): number[] {
  const combien = Math.min(places.length, PEUPLES_MAX, Math.max(PEUPLES_MIN, Math.round(places.length / EMPLACEMENTS_PAR_PEUPLE)));
  const loin = new Float64Array(places.length).fill(LOIN_D_UN_BERCEAU);
  const out: number[] = [];
  while (out.length < combien) {
    let choisi = -1;
    for (let k = 0; k < places.length; k++) if (loin[k]! > 0 && (choisi < 0 || places[k]!.attrait * loin[k]! > places[choisi]!.attrait * loin[choisi]!)) choisi = k;
    if (choisi < 0) break;
    out.push(choisi);
    const b = places[choisi]!.cellule;
    places.forEach(({ cellule: c }, k) => (loin[k] = Math.min(loin[k]!, Math.hypot(t.x[c]! - t.x[b]!, t.y[c]! - t.y[b]!))));
  }
  return out;
}

/** La terre de chaque peuple : chaque cellule va au berceau qu'on rejoint au moindre effort, mers comprises. */
export const partagerLesPeuples = (t: TerreDeLaCarte, berceaux: readonly number[]): Pays =>
  propager(t, berceaux, () => true, (de, vers) => (t.terre[de] && t.terre[vers] ? effortDuPas(t, de, vers) : COUT_DE_LA_MER * Math.hypot(t.x[de]! - t.x[vers]!, t.y[de]! - t.y[vers]!)));

// ——— Les liens possibles (§35.6) ———

/** Au-delà de cet effort, personne ne fait le chemin ; en mer, au-delà de cette distance. */
const EFFORT_MAX_D_UN_LIEN = 400;
const KM_MAX_EN_MER = 800;

/** Un lien possible entre deux sources (leurs rangs, `a` < `b`), par les cellules de son tracé, de `a` à `b`. */
export interface LienPossible {
  a: number;
  b: number;
  effort: number;
  km: number;
  trace: number[];
}

/** Deux pays qui se touchent sont reliés, par leur passage de frontière le moins coûteux. */
function liensEntrePays(t: TerreDeLaCarte, p: Pays, pas: (de: number, vers: number) => number, effortMax: number): LienPossible[] {
  const mieux = new Map<number, { a: number; b: number; effort: number; u: number; v: number }>();
  const n = t.terre.length;
  for (let u = 0; u < n; u++) {
    const a = p.source[u]!;
    if (a < 0) continue;
    for (const v of t.voisines[u]!) {
      const b = p.source[v]!;
      if (b <= a) continue;
      const effort = p.effort[u]! + pas(u, v) + p.effort[v]!;
      const connu = mieux.get(a * n + b);
      if (effort <= effortMax && (!connu || effort < connu.effort)) mieux.set(a * n + b, { a, b, effort, u, v });
    }
  }
  const versLaSource = (c: number) => {
    const out: number[] = [];
    for (let x = c; x >= 0; x = p.avant[x]!) out.push(x);
    return out;
  };
  return [...mieux.values()]
    .sort((x, y) => x.a - y.a || x.b - y.b)
    .map(({ a, b, effort, u, v }) => {
      const trace = [...versLaSource(u).reverse(), ...versLaSource(v)];
      return { a, b, effort, km: trace.slice(1).reduce((s, c, k) => s + Math.hypot(t.x[c]! - t.x[trace[k]!]!, t.y[c]! - t.y[trace[k]!]!), 0), trace };
    });
}

/** Les chemins de terre possibles entre les sources d'un partage des pays. */
export const liensDeTerre = (t: TerreDeLaCarte, p: Pays): LienPossible[] => liensEntrePays(t, p, (de, vers) => effortDuPas(t, de, vers), EFFORT_MAX_D_UN_LIEN);

/** Les trajets en mer possibles entre les ports donnés : la même règle, sur l'eau, à la distance. Le rang d'une source est celui du port. */
export function liensDeMer(t: TerreDeLaCarte, geo: Geometrie, ports: readonly number[]): LienPossible[] {
  const distance = (de: number, vers: number) => Math.hypot(t.x[de]! - t.x[vers]!, t.y[de]! - t.y[vers]!);
  // Un port n'est qu'un point de départ : on ne traverse pas sa terre.
  const navigable = (c: number) => geo.cells.water[c] === CELL_WATER.sea;
  return liensEntrePays(t, propager(t, ports, (c) => navigable(c), distance), distance, KM_MAX_EN_MER).filter((l) => l.trace.length > 2);
}
