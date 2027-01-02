import type { MapGeometryBlockData } from "../schemas/blocks/mapGeometry";
import { traceSurUneRoute } from "./climatDeLaCarte";
import { liensDeTerre, partagerLesPays, terreDeLaCarte } from "./terreDeLaCarte";
import { liensPossibles, routesLibres } from "./liens";
import type { AbstractWorld, WorldLink } from "./world";

/**
 * V5-18 (specs/histoire-du-monde.md §35.7, ADR 0227) — les chemins de la carte
 * tels que l'histoire les laisse. Là où les routes naissent de l'histoire, leur
 * tracé ne se garde nulle part : il se recalcule ici, du relief, chaque fois
 * qu'une carte s'ouvre ou qu'un voyage part (même entrée, même tracé).
 */
type Monde = Readonly<Pick<AbstractWorld, "links">> & { sites: readonly Pick<AbstractWorld["sites"][number], "id">[] } & Partial<Pick<AbstractWorld, "possibleLinks" | "terreLibre" | "travelLinks">>;
type Route = MapGeometryBlockData["routes"][number];

/** L'identifiant d'un de nos emplacements (V5-68) dit sa cellule. */
export const idDeLEmplacement = (cellule: number): string => `e-${cellule}`;
const celluleDeLEmplacement = (id: string): number | null => (/^e-\d+$/.test(id) ? Number(id.slice(2)) : null);

const paire = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

/** Le tracé de chaque lien de terre possible, par cellules ; gardé tant que la géométrie vit. */
const gardes = new WeakMap<MapGeometryBlockData, Map<string, number[]>>();
function tracesDe(geo: MapGeometryBlockData, sites: Monde["sites"]): Map<string, number[]> {
  const deja = gardes.get(geo);
  if (deja) return deja;
  const places = sites.flatMap((s) => {
    const cellule = celluleDeLEmplacement(s.id);
    return cellule === null ? [] : [{ id: s.id, cellule }];
  });
  const t = terreDeLaCarte(geo);
  const liens = t ? liensDeTerre(t, partagerLesPays(t, places.map((p) => p.cellule))) : [];
  const traces = new Map(liens.map((l) => [paire(places[l.a]!.id, places[l.b]!.id), l.trace]));
  gardes.set(geo, traces);
  return traces;
}

/**
 * La géométrie avec les chemins du monde, là où ils naissent de l'histoire ;
 * telle quelle ailleurs. `tous` : aussi ceux que personne n'a tracés, pour ce
 * qui ne doit pas bouger quand un chemin s'ouvre (les hameaux de la contrée).
 */
export function avecSesChemins(geo: MapGeometryBlockData, world: Monde, tous = false): MapGeometryBlockData {
  if (!routesLibres(world)) return geo;
  const traces = tracesDe(geo, world.sites);
  const { center } = geo.cells;
  const routes = (tous ? liensPossibles(world) : world.links).flatMap((l): Route[] => {
    const trace = l.kind === "sea" ? undefined : traces.get(paire(l.a, l.b));
    return trace ? [{ kind: l.kind, points: trace.flatMap((c) => [center[2 * c]!, center[2 * c + 1]!]) }] : [];
  });
  return { ...geo, routes: [...geo.routes.filter((r) => r.kind === "sea"), ...routes] };
}

/** Au-delà de cette distance d'une ville, une route ne la dessert pas ; en unités de la carte. */
const MARGE = 0.03;

/**
 * Une carte dessinée garde ses traits ; seul leur genre suit l'histoire
 * (V4-214) : un sentier devenu route se dessine en route. Là où les chemins
 * naissent de l'histoire, `avecSesChemins` a déjà tout dit.
 */
export function auGenreDeLHistoire(geo: MapGeometryBlockData, world: Monde): MapGeometryBlockData {
  if (routesLibres(world)) return avecSesChemins(geo, world);
  const places = new Map(geo.sites.map((s) => [s.id, s]));
  const marge = MARGE * Math.max(geo.width, geo.height) * 10;
  const bornes = geo.routes.map(({ points }) => {
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (let k = 0; k < points.length; k += 2) [x0, y0, x1, y1] = [Math.min(x0, points[k]!), Math.min(y0, points[k + 1]!), Math.max(x1, points[k]!), Math.max(y1, points[k + 1]!)];
    return { x0: x0 - marge, y0: y0 - marge, x1: x1 + marge, y1: y1 + marge };
  });
  const liens = world.travelLinks ?? world.links;
  const genres = new Set(liens.map((l) => `${paire(l.a, l.b)}|${l.kind}`));
  const change = new Map<string, "road" | "trail">();
  for (const l of liens) {
    const [a, b] = [places.get(l.a), places.get(l.b)];
    if (l.kind === "sea" || !a || !b) continue;
    const autre = l.kind === "road" ? "trail" : "road";
    if (genres.has(`${paire(l.a, l.b)}|${autre}`)) continue;
    const routes = geo.routes.filter((r, k) => r.kind !== "sea" && [a, b].every((p) => p.x >= bornes[k]!.x0 && p.x <= bornes[k]!.x1 && p.y >= bornes[k]!.y0 && p.y <= bornes[k]!.y1));
    const suivre = (kind: WorldLink["kind"]) => traceSurUneRoute({ ...geo, routes }, { from: l.a, to: l.b, kind, km: l.distanceKm });
    if (suivre(l.kind)) continue;
    const trace = suivre(autre);
    trace?.slice(1).forEach((q, k) => {
      const cle = troncon(trace[k]!.x, trace[k]!.y, q.x, q.y);
      if (change.get(cle) !== "road") change.set(cle, l.kind as "road" | "trail");
    });
  }
  return change.size === 0 ? geo : { ...geo, routes: geo.routes.flatMap((r) => decouper(r, change)) };
}

const troncon = (ax: number, ay: number, bx: number, by: number) => (ax < bx || (ax === bx && ay < by) ? `${ax},${ay},${bx},${by}` : `${bx},${by},${ax},${ay}`);

/** Une route coupée là où son genre change. */
function decouper(r: Route, change: ReadonlyMap<string, "road" | "trail">): Route[] {
  if (r.kind === "sea") return [r];
  const out: Route[] = [];
  for (let k = 2; k < r.points.length; k += 2) {
    const [ax, ay, bx, by] = [r.points[k - 2]!, r.points[k - 1]!, r.points[k]!, r.points[k + 1]!];
    const kind = change.get(troncon(ax, ay, bx, by)) ?? r.kind;
    const dernier = out.at(-1);
    if (dernier?.kind === kind) dernier.points.push(bx, by);
    else out.push({ kind, points: [ax, ay, bx, by] });
  }
  return out;
}
