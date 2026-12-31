import { COORD_SCALE, type MapGeometryBlockData } from "../schemas/blocks/mapGeometry";
import type { SettlementZone } from "../schemas/blocks/settlement";
import { maitresDesCellules } from "./frontieres";
import type { AbstractWorld } from "./world";

/**
 * V3.2-142 (ADR 0133) — ce qu'on envoie au navigateur pour dessiner la carte
 * du monde : la géométrie gardée à l'import (V3.2-141), réduite à ce que sait
 * le personnage.
 *
 * Le filtre se fait ici, côté serveur, avant l'envoi (règle absolue 5) : une
 * ville que le personnage ne connaît pas n'est jamais dans la réponse, ni son
 * nom, ni sa position. Le MJ reçoit tout (`{ kind: "all" }`).
 *
 * Ce que sait le personnage, pour l'instant : les villes découvertes, et les
 * cellules à portée de l'une d'elles. Les chemins parcourus s'y ajouteront
 * quand le voyage les retiendra.
 *
 * Les coordonnées restent des entiers en dixièmes d'unité (`COORD_SCALE`),
 * comme dans la géométrie : la réponse reste compacte.
 */

export type MapKnowledge =
  | { kind: "all" }
  | {
      kind: "known";
      /** Les villes connues, par leur identifiant du monde abstrait (`b-12`). */
      siteIds: ReadonlySet<string>;
      /** Les États dont le personnage connaît le nom (sa faction est découverte). */
      stateIds: ReadonlySet<string>;
      /** Jusqu'où, autour d'une ville connue, le pays est connu. */
      radiusKm: number;
    };

export interface MapViewSite {
  id: string;
  /** V3.2-143 : la page du wiki de la ville, quand elle en a une, pour y poser le groupe. */
  entityId: string | null;
  name: string;
  x: number;
  y: number;
  zone: SettlementZone;
}

export interface MapView {
  /** Toute la carte (vue du MJ) : ce qui n'est pas dessiné est la haute mer, pas l'inconnu. */
  whole: boolean;
  width: number;
  height: number;
  kmPerUnit: number;
  vertices: number[];
  cells: MapGeometryBlockData["cells"];
  rivers: MapGeometryBlockData["rivers"];
  routes: MapGeometryBlockData["routes"];
  /** Une côte entièrement connue est une boucle fermée ; coupée au bord du connu, une ligne ouverte. */
  coasts: { kind: "land" | "lake"; closed: boolean; vertices: number[] }[];
  sites: MapViewSite[];
  states: { id: string; name: string }[];
  /** V3.2-198 — la carte à une date (MJ) : les villes de la carte en ruine cette année-là, dessinées en croix ; V4-266 : celles du présent, au présent libre. */
  ruines?: { name: string; x: number; y: number }[];
  /** V3.2-198 — teinter les terres de chaque État (la carte à une date). */
  teintes?: boolean;
}

/** Coupe une suite d'éléments en morceaux consécutifs gardés ; une boucle peut se refermer par-dessus son début. */
function runs<T>(items: readonly T[], keep: (item: T) => boolean, closed: boolean): { items: T[]; closed: boolean }[] {
  if (items.length === 0) return [];
  if (items.every(keep)) return [{ items: [...items], closed }];
  // Une boucle commence juste après un élément écarté : aucun morceau ne chevauche le début.
  const start = closed ? (items.findIndex((item) => !keep(item)) + 1) % items.length : 0;
  const ordered = closed ? [...items.slice(start), ...items.slice(0, start)] : items;
  const out: { items: T[]; closed: boolean }[] = [];
  let current: T[] = [];
  for (const item of ordered) {
    if (keep(item)) current.push(item);
    else if (current.length > 0) {
      out.push({ items: current, closed: false });
      current = [];
    }
  }
  if (current.length > 0) out.push({ items: current, closed: false });
  return out;
}

/**
 * V4-266 — la carte d'un présent libre : la géométrie garde les frontières de
 * la carte générée ; celles du présent se lisent dans le monde, et une ville
 * vide devient une ruine.
 */
function auPresentDeLHistoire(geo: MapGeometryBlockData, world: AbstractWorld): { geo: MapGeometryBlockData; ruines: MapGeometryBlockData["sites"] } {
  const villes = new Map(world.sites.map((s) => [s.id, s]));
  const vide = (id: string) => villes.get(id)?.settlement.population === 0;
  const sites = geo.sites.filter((s) => !vide(s.id));
  const state = maitresDesCellules(geo.cells, sites.map((s) => ({ x: s.x, y: s.y, maitre: villes.get(s.id)?.stateId ?? null })));
  return { geo: { ...geo, cells: { ...geo.cells, state }, sites }, ruines: geo.sites.filter((s) => vide(s.id)) };
}

const sansLesVilles = (geo: MapGeometryBlockData, retirees: ReadonlySet<string>): { geo: MapGeometryBlockData; ruines: MapGeometryBlockData["sites"] } =>
  retirees.size === 0 ? { geo, ruines: [] } : { geo: { ...geo, sites: geo.sites.filter((s) => !retirees.has(s.id)) }, ruines: geo.sites.filter((s) => retirees.has(s.id)) };

/**
 * `pages` : la page de chaque ville qui en a une (`generated_world.places`), par identifiant de ville.
 * `retirees` (V5-14) : les villes que le MJ a retirées ; elles se dessinent en ruine.
 */
export function mapViewOf(geometrie: MapGeometryBlockData, world: AbstractWorld, knowledge: MapKnowledge, pages: ReadonlyMap<string, string> = new Map(), retirees: ReadonlySet<string> = new Set()): MapView {
  const { geo, ruines: vides } = world.presentLibre ? auPresentDeLHistoire(geometrie, world) : sansLesVilles(geometrie, retirees);
  const siteById = new Map(world.sites.map((s) => [s.id, s]));
  const enRuine = (sites: typeof vides) => (sites.length === 0 ? {} : { ruines: sites.map((s) => ({ name: siteById.get(s.id)?.name ?? s.id, x: s.x, y: s.y })) });
  const toSite = (p: MapGeometryBlockData["sites"][number]): MapViewSite[] => {
    const site = siteById.get(p.id);
    return site ? [{ id: p.id, entityId: pages.get(p.id) ?? null, name: site.name, x: p.x, y: p.y, zone: site.settlement.zone }] : [];
  };
  const base = { width: geo.width, height: geo.height, kmPerUnit: geo.kmPerUnit };

  if (knowledge.kind === "all") {
    return {
      ...base,
      whole: true,
      vertices: geo.vertices,
      cells: geo.cells,
      rivers: geo.rivers,
      routes: geo.routes,
      coasts: geo.coasts.map((c) => ({ ...c, closed: true })),
      sites: geo.sites.flatMap(toSite),
      states: world.states.map((s) => ({ id: s.id, name: s.name })),
      ...enRuine(vides),
    };
  }

  const known = geo.sites.filter((s) => knowledge.siteIds.has(s.id));
  // Portée en coordonnées stockées : km → unités de la carte → dixièmes.
  const reach = (knowledge.radiusKm / geo.kmPerUnit) * COORD_SCALE;
  const inReach = (x: number, y: number) => known.some((s) => Math.hypot(s.x - x, s.y - y) <= reach);

  const cellCount = geo.cells.vertices.length;
  const keptCells: number[] = [];
  for (let c = 0; c < cellCount; c++) if (inReach(geo.cells.center[2 * c], geo.cells.center[2 * c + 1])) keptCells.push(c);
  const cellIndex = new Map(keptCells.map((c, i) => [c, i]));

  // Les sommets des cellules gardées, renumérotés dans l'ordre où on les rencontre.
  const vertexIndex = new Map<number, number>();
  const vertices: number[] = [];
  const remap = (v: number) => {
    let i = vertexIndex.get(v);
    if (i === undefined) {
      i = vertexIndex.size;
      vertexIndex.set(v, i);
      vertices.push(geo.vertices[2 * v], geo.vertices[2 * v + 1]);
    }
    return i;
  };

  const cells: MapView["cells"] = { center: [], vertices: [], height: [], biome: [], state: [], water: [] };
  for (const c of keptCells) {
    cells.center.push(geo.cells.center[2 * c], geo.cells.center[2 * c + 1]);
    cells.vertices.push(geo.cells.vertices[c].map(remap));
    cells.height.push(geo.cells.height[c]);
    cells.biome.push(geo.cells.biome[c]);
    cells.state.push(geo.cells.state[c]);
    cells.water.push(geo.cells.water[c]);
  }

  const coasts = geo.coasts.flatMap((coast) =>
    runs(coast.vertices, (v) => vertexIndex.has(v), true)
      .filter((r) => r.items.length >= 2)
      .map((r) => ({ kind: coast.kind, closed: r.closed, vertices: r.items.map((v) => vertexIndex.get(v) ?? 0) }))
  );

  const rivers = geo.rivers.flatMap((river) =>
    runs(river.cells, (c) => cellIndex.has(c), false)
      .filter((r) => r.items.length >= 2)
      .map((r) => ({ cells: r.items.map((c) => cellIndex.get(c) ?? 0), width: river.width }))
  );

  const routes = geo.routes.flatMap((route) => {
    const points = Array.from({ length: route.points.length / 2 }, (_, i) => [route.points[2 * i], route.points[2 * i + 1]] as const);
    return runs(points, ([x, y]) => inReach(x, y), false)
      .filter((r) => r.items.length >= 2)
      .map((r) => ({ kind: route.kind, points: r.items.flatMap(([x, y]) => [x, y]) }));
  });

  return {
    ...base,
    whole: false,
    vertices,
    cells,
    rivers,
    routes,
    coasts,
    sites: known.flatMap(toSite),
    states: world.states.filter((s) => knowledge.stateIds.has(s.id)).map((s) => ({ id: s.id, name: s.name })),
    ...enRuine(vides.filter((s) => knowledge.siteIds.has(s.id))),
  };
}

/**
 * Les frontières : chaque arête partagée par deux cellules de terre qui
 * n'appartiennent pas au même État (ou dont une n'appartient à aucun).
 * Un segment par arête : x1, y1, x2, y2, en coordonnées stockées.
 */
export function stateBorders(view: Pick<MapView, "vertices" | "cells">): [number, number, number, number][] {
  const owner = new Map<string, number>();
  const out: [number, number, number, number][] = [];
  view.cells.vertices.forEach((loop, cell) => {
    if (view.cells.water[cell] !== 0) return;
    loop.forEach((a, k) => {
      const b = loop[(k + 1) % loop.length];
      const key = a < b ? `${a}|${b}` : `${b}|${a}`;
      const other = owner.get(key);
      if (other === undefined) {
        owner.set(key, cell);
        return;
      }
      if (view.cells.state[other] !== view.cells.state[cell]) {
        out.push([view.vertices[2 * a], view.vertices[2 * a + 1], view.vertices[2 * b], view.vertices[2 * b + 1]]);
      }
    });
  });
  return out;
}

/**
 * Lissage de Chaikin : chaque arête donne deux points, au quart et aux trois
 * quarts. Une ligne ouverte garde ses deux extrémités. Points à plat.
 */
export function smoothPolyline(points: readonly number[], closed: boolean, iterations: number): number[] {
  let current = [...points];
  for (let it = 0; it < iterations; it++) {
    const n = current.length / 2;
    if (n < 3) return current;
    const next: number[] = closed ? [] : [current[0], current[1]];
    const edges = closed ? n : n - 1;
    for (let i = 0; i < edges; i++) {
      const j = (i + 1) % n;
      const [x0, y0, x1, y1] = [current[2 * i], current[2 * i + 1], current[2 * j], current[2 * j + 1]];
      next.push(0.75 * x0 + 0.25 * x1, 0.75 * y0 + 0.25 * y1, 0.25 * x0 + 0.75 * x1, 0.25 * y0 + 0.75 * y1);
    }
    if (!closed) next.push(current[2 * n - 2], current[2 * n - 1]);
    current = next;
  }
  return current;
}
