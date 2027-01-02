import { CELL_WATER, COORD_SCALE, type MapGeometryBlockData } from "../../schemas/blocks/mapGeometry";
import { reliefDe } from "../../economie/familles";
import { BIOMES, type Biome } from "../biomes";
import { altitudeDeLaHauteur, traceSurUneRoute } from "../climatDeLaCarte";
import { CLIMAT_DU_BIOME } from "../climatDuBiome";
import { fertiliteDe, type Lieu, type Ressource } from "../milieu";
import { apportDeLaCellule, partagerLesPays, terreDeLaCarte } from "../terreDeLaCarte";
import type { AbstractWorld } from "../world";
import { regimeDe, REGLAGES, RURAUX_PAR_CITADIN, type Regime } from "./reglages";
import { deriveSeed } from "../seed";
import { froisser, type PointKm } from "./trace";

/**
 * V5-11 (specs/generation-du-monde.md §12.3) — ce que le palier Monde dit à la
 * contrée : les faits de chaque cellule, ses voisines, le pays dont elle
 * relève, ses ruraux, et les tracés qui la traversent. Un index calculé une
 * fois par carte lue et gardé en mémoire, jamais en base (règle 16).
 */

export interface VilleDuMonde extends PointKm {
  id: string;
  name: string;
  /** Celle que la carte donnait à l'import : une guerre ou une famine ne déplace pas les villages (`mapPopulation`). */
  population: number;
  biome: Biome;
  cultureId: string | null;
  resources: readonly Ressource[] | undefined;
  port: boolean;
  cellule: number;
}

/** L'arête qui sépare deux cellules : `a` et `b` dans l'ordre des sommets de la carte, le même vu des deux côtés. */
export interface Arete {
  voisine: number;
  sommets: readonly [number, number];
  a: PointKm;
  b: PointKm;
}

export interface CelluleDuMonde extends PointKm {
  numero: number;
  biome: Biome;
  /** Voir `CELL_WATER`. */
  eau: 0 | 1 | 2;
  altitude: number;
  temperature: number;
  pluie: number;
  /** L'encadrement de la cellule, en km. */
  bornes: { x0: number; y0: number; x1: number; y1: number };
  aire: number;
  aretes: readonly Arete[];
  /** Une rivière ou un lac la touche. */
  eauDouce: boolean;
  /** Une route ou un sentier de la carte y passe. */
  voie: boolean;
  regime: Regime;
  /** La ville dont elle est le pays ; `null` : de l'eau, ou un monde sans ville placée. */
  pays: string | null;
  ruraux: number;
  /** V5-17 — sa terre telle que toute la carte la voit ; absente d'un monde créé avant : la fertilité y reste celle du biome. */
  lieu?: Lieu;
}

export interface TronconDeRiviere {
  largeur: number;
  ligne: readonly PointKm[];
}
export interface TronconDeVoie {
  genre: "road" | "trail";
  ligne: readonly PointKm[];
  /** Un sentier que la carte ne trace pas : il ne franchit pas la mer. */
  sansTrace?: true;
}

export type LienDuMonde = Pick<AbstractWorld["links"][number], "a" | "b" | "kind" | "distanceKm">;
export type MondeAIndexer = Pick<AbstractWorld, "seed" | "sites"> & { links: readonly LienDuMonde[] };

export interface MondeDeLaContree {
  graine: number;
  largeurKm: number;
  hauteurKm: number;
  /** L'écart ordinaire entre deux centres de cellules. */
  espacement: number;
  cellules: readonly CelluleDuMonde[];
  villes: ReadonlyMap<string, VilleDuMonde>;
  /** Les cellules de chaque pays. */
  pays: ReadonlyMap<string, readonly number[]>;
  /** Les cellules dont le centre est à moins de `rayon` km du rectangle, dans l'ordre de leur numéro. */
  autour(r: { x0: number; y0: number; x1: number; y1: number }, rayon: number): CelluleDuMonde[];
  rivieresDans(r: { x0: number; y0: number; x1: number; y1: number }): TronconDeRiviere[];
  voiesDans(r: { x0: number; y0: number; x1: number; y1: number }): TronconDeVoie[];
  /** Le contour froissé d'une arête de côte. */
  cote(a: Arete): readonly PointKm[];
  /** Le tracé fin d'un lien de terre, de `a` à `b` ; `null` si la carte ne place pas ses villes. */
  traceDuLien(a: string, b: string): readonly PointKm[] | null;
}

const AMPLEUR_DE_COTE = 0.16;
const AMPLEUR_DE_RIVIERE = 0.12;
const AMPLEUR_DE_VOIE = 0.05;
/** Un tracé froissé ne s'écarte jamais de plus de cette part de sa longueur. */
const MARGE_DE_TRACE = 0.3;

type Rect = { x0: number; y0: number; x1: number; y1: number };
const touche = (a: Rect, b: Rect) => a.x0 <= b.x1 && a.x1 >= b.x0 && a.y0 <= b.y1 && a.y1 >= b.y0;
const bornesDe = (points: readonly PointKm[], marge = 0): Rect => ({
  x0: Math.min(...points.map((p) => p.x)) - marge,
  y0: Math.min(...points.map((p) => p.y)) - marge,
  x1: Math.max(...points.map((p) => p.x)) + marge,
  y1: Math.max(...points.map((p) => p.y)) + marge,
});
const memo = <C, V>(f: (c: C) => V) => {
  const vus = new Map<C, V>();
  return (c: C): V => {
    if (!vus.has(c)) vus.set(c, f(c));
    return vus.get(c)!;
  };
};

/** Un tronçon posé dans un sens fixe : par ses deux bouts, sans regarder qui le demande. */
const ordonner = (a: PointKm, b: PointKm): [PointKm, PointKm, boolean] => (a.x < b.x || (a.x === b.x && a.y <= b.y) ? [a, b, false] : [b, a, true]);

/**
 * `tire` (V5-14) : la carte d'avant les retouches du MJ. Les pays et leurs
 * ruraux se partagent sur elle : une ville ajoutée ou déplacée vit au pays de
 * ses voisines, et aucun village déjà vu ne change de place à cause d'elle.
 */
export function indexerLaContree(geo: MapGeometryBlockData, monde: MondeAIndexer, tire?: { geo: Pick<MapGeometryBlockData, "sites" | "routes">; sites: MondeAIndexer["sites"] }): MondeDeLaContree {
  const km = geo.kmPerUnit / COORD_SCALE;
  const { cells } = geo;
  const n = cells.height.length;
  const sommet = (v: number): PointKm => ({ x: geo.vertices[2 * v]! * km, y: geo.vertices[2 * v + 1]! * km });
  const [largeurKm, hauteurKm] = [geo.width * geo.kmPerUnit, geo.height * geo.kmPerUnit];
  const espacement = Math.sqrt((largeurKm * hauteurKm) / Math.max(1, n));

  // Les arêtes communes : deux cellules qui partagent deux sommets de suite.
  const parArete = new Map<string, number[]>();
  for (let c = 0; c < n; c++) {
    const boucle = cells.vertices[c]!;
    boucle.forEach((v, k) => {
      const w = boucle[(k + 1) % boucle.length]!;
      const cle = v < w ? `${v}|${w}` : `${w}|${v}`;
      parArete.set(cle, [...(parArete.get(cle) ?? []), c]);
    });
  }

  const deLaRiviere = new Set(geo.rivers.flatMap((r) => r.cells));
  const cellules: CelluleDuMonde[] = [];
  for (let c = 0; c < n; c++) {
    const boucle = cells.vertices[c]!;
    const contour = boucle.map(sommet);
    const aretes = boucle.flatMap((v, k): Arete[] => {
      const w = boucle[(k + 1) % boucle.length]!;
      const sommets = v < w ? ([v, w] as const) : ([w, v] as const);
      const voisine = parArete.get(sommets.join("|"))!.find((x) => x !== c);
      return voisine === undefined ? [] : [{ voisine, sommets, a: sommet(sommets[0]), b: sommet(sommets[1]) }];
    });
    const biome = BIOMES[cells.biome[c]!]!;
    const altitude = altitudeDeLaHauteur(cells.height[c]!, geo.climate?.heightExponent ?? 2);
    const pluie = cells.prec?.[c] ?? CLIMAT_DU_BIOME[biome].P;
    cellules.push({
      numero: c,
      x: cells.center[2 * c]! * km,
      y: cells.center[2 * c + 1]! * km,
      biome,
      eau: cells.water[c]!,
      altitude,
      temperature: cells.temp?.[c] ?? CLIMAT_DU_BIOME[biome].T,
      pluie,
      bornes: bornesDe(contour),
      aire: Math.abs(contour.reduce((s, p, k) => s + p.x * contour[(k + 1) % contour.length]!.y - contour[(k + 1) % contour.length]!.x * p.y, 0)) / 2,
      aretes,
      eauDouce: cells.water[c] === CELL_WATER.land && (deLaRiviere.has(c) || aretes.some((a) => cells.water[a.voisine] === CELL_WATER.lake)),
      voie: false,
      regime: regimeDe({ biome, pluie, relief: reliefDe(altitude) }),
      pays: null,
      ruraux: 0,
    });
  }

  // Le quadrillage des centres : on ne cherche une cellule que dans les paniers voisins.
  const paniers = new Map<string, number[]>();
  const panier = (v: number) => Math.floor(v / espacement);
  for (const c of cellules) {
    const cle = `${panier(c.x)},${panier(c.y)}`;
    paniers.set(cle, [...(paniers.get(cle) ?? []), c.numero]);
  }
  const autour: MondeDeLaContree["autour"] = (r, rayon) => {
    const out: number[] = [];
    for (let i = panier(r.x0 - rayon); i <= panier(r.x1 + rayon); i++) for (let j = panier(r.y0 - rayon); j <= panier(r.y1 + rayon); j++) out.push(...(paniers.get(`${i},${j}`) ?? []));
    return out.sort((a, b) => a - b).flatMap((c) => {
      const p = cellules[c]!;
      return Math.hypot(Math.max(r.x0 - p.x, 0, p.x - r.x1), Math.max(r.y0 - p.y, 0, p.y - r.y1)) < rayon ? [p] : [];
    });
  };
  // V5-17 : un monde dont les villes savent leur terroir partage ses campagnes d'après la terre et l'effort.
  const terre = monde.sites.some((s) => s.land !== undefined) ? terreDeLaCarte(geo) : null;
  if (terre) for (const c of cellules) c.lieu = terre.lieux[c.numero]!;

  const celluleEn = (p: PointKm): number => {
    for (let rayon = 2 * espacement; ; rayon *= 2) {
      const pres = autour({ x0: p.x, y0: p.y, x1: p.x, y1: p.y }, rayon);
      if (pres.length > 0 || rayon > largeurKm + hauteurKm) return pres.reduce((m, c) => (m === null || dist2(c, p) < dist2(m, p) ? c : m), null as CelluleDuMonde | null)?.numero ?? -1;
    }
  };

  const placer = (places: MapGeometryBlockData["sites"], sitesDuMonde: MondeAIndexer["sites"]) => {
    const sites = new Map(sitesDuMonde.map((s) => [s.id, s]));
    const out = new Map<string, VilleDuMonde>();
    for (const s of places) {
      const site = sites.get(s.id);
      if (!site) continue;
      const p = { x: s.x * km, y: s.y * km };
      const { settlement } = site;
      out.set(s.id, { ...p, id: s.id, name: site.name, population: site.mapPopulation ?? settlement.population, biome: settlement.biome, cultureId: site.cultureId, resources: settlement.resources, port: settlement.townFeatures?.port === true, cellule: celluleEn(p) });
    }
    return out;
  };
  const villes = placer(geo.sites, monde.sites);
  const villesTirees = tire ? placer(tire.geo.sites, tire.sites) : villes;

  // Les voies de la carte, tronçon par tronçon ; leur genre est celui que la simulation leur donne aujourd'hui (V4-214).
  const routes = geo.routes.flatMap((r) => {
    if (r.kind === "sea") return [];
    const points: PointKm[] = [];
    for (let k = 0; k < r.points.length; k += 2) points.push({ x: r.points[k]! * km, y: r.points[k + 1]! * km });
    return [{ kind: r.kind, points, bornes: bornesDe(points) }];
  });
  const cleDuTroncon = (a: PointKm, b: PointKm) => {
    const [p, q] = ordonner(a, b);
    return [p.x, p.y, q.x, q.y].map((v) => Math.round(v / km)).join(",");
  };
  for (const r of tire?.geo.routes ?? geo.routes) for (let k = 0; r.kind !== "sea" && k < r.points.length; k += 2) {
    const c = celluleEn({ x: r.points[k]! * km, y: r.points[k + 1]! * km });
    if (c >= 0) cellules[c]!.voie = true;
  }
  const froisserLaVoie = memo((cle: string) => {
    const [ax, ay, bx, by] = cle.split(",").map(Number) as [number, number, number, number];
    return froisser(monde.seed, ["voie", cle], { x: ax * km, y: ay * km }, { x: bx * km, y: by * km }, AMPLEUR_DE_VOIE);
  });

  const duLien = memo((cle: string): { points: PointKm[]; surLaCarte: boolean } | null => {
    const [a, b] = cle.split("|") as [string, string];
    const lien = monde.links.find((l) => l.kind !== "sea" && ((l.a === a && l.b === b) || (l.a === b && l.b === a)));
    const [va, vb] = [villes.get(a), villes.get(b)];
    if (!lien || !va || !vb) return null;
    const boite = bornesDe([va, vb]);
    // La carte a pu tracer un sentier là où la simulation voit une route : on cherche le tracé sous l'un et l'autre genre.
    const proches = geo.routes.filter((_, k) => geo.routes[k]!.kind !== "sea" && touche(bornesDesRoutes[k]!, boite));
    for (const kind of lien.kind === "road" ? (["road", "trail"] as const) : (["trail", "road"] as const)) {
      const trace = traceSurUneRoute({ ...geo, routes: proches }, { from: a, to: b, kind, km: lien.distanceKm });
      if (trace) return { points: trace.map((p) => ({ x: p.x * km, y: p.y * km })), surLaCarte: true };
    }
    return { points: [va, vb], surLaCarte: false };
  });
  const bornesDesRoutes = geo.routes.map((r) => {
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (let k = 0; k < r.points.length; k += 2) [x0, y0, x1, y1] = [Math.min(x0, r.points[k]!), Math.min(y0, r.points[k + 1]!), Math.max(x1, r.points[k]!), Math.max(y1, r.points[k + 1]!)];
    return { x0: x0 * km, y0: y0 * km, x1: x1 * km, y1: y1 * km };
  });

  // Le pays d'une ville : les cellules de terre qu'elle atteint au moindre effort (V5-17) ; là où aucune ne va à pied, et dans un
  // monde d'avant, celles dont elle est la plus proche. Deux villes dans une même cellule se partagent son pays.
  const liste = [...villesTirees.values()];
  const deTerre = (v: VilleDuMonde) => (cellules[v.cellule]?.eau === CELL_WATER.land ? v.cellule : (cellules[v.cellule]?.aretes.map((a) => a.voisine).find((c) => cellules[c]!.eau === CELL_WATER.land) ?? -1));
  const partage = terre && partagerLesPays(terre, liste.map(deTerre));
  const pays = new Map<string, number[]>();
  for (const c of cellules) {
    if (c.eau !== CELL_WATER.land || liste.length === 0) continue;
    const ville = liste[partage?.source[c.numero] ?? -1] ?? liste.reduce((m, v) => (dist2(v, c) < dist2(m, c) ? v : m));
    c.pays = ville.id;
    pays.set(ville.id, [...(pays.get(ville.id) ?? []), c.numero]);
  }
  const citadins = new Map<string, number>();
  for (const v of liste) {
    const hote = pays.has(v.id) ? v.id : (cellules[v.cellule]?.pays ?? null);
    if (hote) citadins.set(hote, (citadins.get(hote) ?? 0) + v.population);
  }
  for (const [id, siennes] of pays) {
    const gens = citadins.get(id) ?? 0;
    const leurs = siennes.map((c) => cellules[c]!);
    if (terre && partage) repartir(leurs.map((c) => ({ c, plafond: plafondDe(c), poids: apportDeLaCellule(terre, partage, c.numero) })), gens);
    else partagerLesRuraux(leurs, villesTirees.get(id)!, gens);
  }

  const rivieres = geo.rivers.flatMap((r, k) =>
    r.cells.slice(1).map((vers, t) => {
      const [a, b] = [cellules[r.cells[t]!]!, cellules[vers]!];
      return { cle: `${k}:${t}`, a, b, largeur: r.width, bornes: bornesDe([a, b], Math.hypot(b.x - a.x, b.y - a.y) * MARGE_DE_TRACE) };
    })
  );
  const ligneDeRiviere = memo((t: (typeof rivieres)[number]) => froisser(monde.seed, ["riviere", t.cle], t.a, t.b, AMPLEUR_DE_RIVIERE));
  const cote = memo((cle: string) => {
    const [a, b] = cle.split("|").map(Number) as [number, number];
    return froisser(monde.seed, ["cote", cle], sommet(a), sommet(b), AMPLEUR_DE_COTE);
  });
  const liensDeTerre = monde.links.filter((l) => l.kind !== "sea" && villes.has(l.a) && villes.has(l.b)).map((l) => ({ ...l, bornes: bornesDe([villes.get(l.a)!, villes.get(l.b)!], l.distanceKm * 0.25) }));

  return {
    graine: monde.seed,
    largeurKm,
    hauteurKm,
    espacement,
    cellules,
    villes,
    pays,
    autour,
    rivieresDans: (r) => rivieres.filter((t) => touche(t.bornes, r)).map((t) => ({ largeur: t.largeur, ligne: ligneDeRiviere(t) })),
    voiesDans: (r) => {
      const genres = new Map<string, "road" | "trail">();
      for (const route of routes) {
        if (!touche(route.bornes, { x0: r.x0 - espacement, y0: r.y0 - espacement, x1: r.x1 + espacement, y1: r.y1 + espacement })) continue;
        route.points.slice(1).forEach((q, k) => {
          const p = route.points[k]!;
          if (!touche(bornesDe([p, q], Math.hypot(q.x - p.x, q.y - p.y) * MARGE_DE_TRACE), r)) return;
          const cle = cleDuTroncon(p, q);
          if (genres.get(cle) !== "road") genres.set(cle, route.kind);
        });
      }
      const simules = new Map<string, "road" | "trail">();
      const directs: TronconDeVoie[] = [];
      for (const l of liensDeTerre) {
        if (l.kind === "sea" || !touche(l.bornes, r)) continue;
        const trace = duLien(`${l.a}|${l.b}`);
        if (!trace) continue;
        if (!trace.surLaCarte) {
          const [p, q] = ordonner(trace.points[0]!, trace.points[1]!);
          directs.push({ genre: l.kind, ligne: froisserLaVoie(cleDuTroncon(p, q)), sansTrace: true });
        } else trace.points.slice(1).forEach((q, k) => {
          const cle = cleDuTroncon(trace.points[k]!, q);
          if (simules.get(cle) !== "road") simules.set(cle, l.kind as "road" | "trail");
        });
      }
      return [...[...genres].map(([cle, genre]) => ({ genre: simules.get(cle) ?? genre, ligne: froisserLaVoie(cle) })), ...directs];
    },
    cote: (a) => cote(a.sommets.join("|")),
    traceDuLien: (a, b) => {
      const trace = duLien(`${a}|${b}`);
      if (!trace) return null;
      return trace.points.slice(1).flatMap((q, k) => {
        const p = trace.points[k]!;
        const ligne = froisserLaVoie(cleDuTroncon(p, q));
        const dansLeSens = ordonner(p, q)[2] ? [...ligne].reverse() : ligne;
        return k === 0 ? dansLeSens : dansLeSens.slice(1);
      });
    },
  };
}

const dist2 = (a: PointKm, b: PointKm) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;

/** À cette distance de la ville, une cellule attire deux fois moins de monde. */
const KM_DE_LA_VILLE = 40;
/** Une cellule sans voie ni eau douce attire si peu de monde, et n'en nourrit que cette part. */
const PART_A_L_ECART = 0.12;
/** Une source ou une oasis nourrit tant de gens. */
export const RURAUX_PAR_OASIS = 900;
const OASIS_MAX = 2;

/** Ce que la terre d'une cellule peut nourrir de ruraux, d'après les seuls faits du palier Monde. */
function plafondDe(c: CelluleDuMonde): number {
  const { champs, labourable } = REGLAGES[c.regime];
  if (c.regime === "desert" && !c.eauDouce) return OASIS_MAX * RURAUX_PAR_OASIS;
  // V5-17 : l'eau proche compte déjà dans la fertilité d'une terre connue, et l'effort jusqu'à la ville dans ce qu'elle lui apporte.
  return (c.lieu || c.voie || c.eauDouce ? 1 : 2 * PART_A_L_ECART) * ((c.aire * labourable * Math.min(1, fertiliteDeLaCellule(c))) / champs) * 100;
}

export function fertiliteDeLaCellule(c: CelluleDuMonde): number {
  return fertiliteDe(c.lieu ?? { biome: c.biome, T: c.temperature, P: c.pluie, riviere: c.eauDouce, altitude: c.altitude, cotiere: false });
}

/** Les ruraux d'un pays dans un monde créé avant V5-17 : la distance à vol d'oiseau, et une cellule sans voie ni eau douce presque vide. */
function partagerLesRuraux(siennes: readonly CelluleDuMonde[], ville: PointKm, citadins: number): void {
  repartir(
    siennes.map((c) => ({ c, plafond: plafondDe(c), poids: (fertiliteDeLaCellule(c) * c.aire * (c.voie || c.eauDouce ? 1 : PART_A_L_ECART)) / (1 + dist2(c, ville) / KM_DE_LA_VILLE ** 2) })),
    citadins
  );
}

/**
 * La part des ruraux de chaque cellule d'un pays : cinq pour une personne en
 * ville, selon le `poids` de la cellule, sans dépasser ce qu'elle porte. V5-17
 * (§35.4) : le poids est ce qu'elle apporte au terroir, donc une ville pleine a
 * un pays plein, et une ville à moitié vide un pays à moitié en friche. Un pays
 * trop pauvre pour sa ville reste sous son compte : elle vit de ce qu'on lui apporte.
 */
function repartir(cellules: readonly { c: CelluleDuMonde; plafond: number; poids: number }[], citadins: number): void {
  let reste = citadins * RURAUX_PAR_CITADIN;
  let ouvertes = cellules;
  const parts = new Map<CelluleDuMonde, number>();
  while (reste >= 1 && ouvertes.length > 0) {
    const total = ouvertes.reduce((s, o) => s + o.poids, 0);
    if (total <= 0) break;
    const parPoids = reste / total;
    const pleines = ouvertes.filter((o) => o.poids * parPoids >= o.plafond);
    for (const o of pleines.length > 0 ? pleines : ouvertes) {
      const part = pleines.length > 0 ? o.plafond : o.poids * parPoids;
      parts.set(o.c, part);
      reste -= part;
    }
    if (pleines.length === 0) break;
    ouvertes = ouvertes.filter((o) => !pleines.includes(o));
  }
  // Moins d'un hameau : personne ne s'y établit.
  for (const [c, part] of parts) c.ruraux = part < RURAUX_MIN ? 0 : Math.round(part);
}
const RURAUX_MIN = 40;

/** Combien d'oasis dans une cellule de désert sans rivière ni lac. */
export const oasisDe = (c: CelluleDuMonde): number => (c.regime !== "desert" || c.eauDouce || c.ruraux === 0 ? 0 : Math.min(OASIS_MAX, Math.ceil(c.ruraux / RURAUX_PAR_OASIS)));

/** La graine d'un bâtisseur pour une cellule (§12.2). */
export const graineDuBatisseur = (monde: Pick<MondeDeLaContree, "graine">, cellule: number, batisseur: string): number => deriveSeed(monde.graine, "contree", cellule, batisseur);
