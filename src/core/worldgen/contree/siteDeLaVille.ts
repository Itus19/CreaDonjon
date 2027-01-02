import { avecSesChemins } from "../cheminsDeLaCarte";
import { CELL_WATER, type MapGeometryBlockData } from "../../schemas/blocks/mapGeometry";
import { directionDe, ecartDeDirection, vecteurDe, VOIES_DU_SITE_MAX, type SiteDeVille } from "../ville/site";
import type { Contree } from "./assemblage";
import { dansLeCadre, rangDe } from "./cadre";
import { EAU, VOIE } from "./codes";
import type { AbstractWorld } from "../world";
import { indexerLaContree, type LienDuMonde, type MondeDeLaContree } from "./monde";
import type { PointKm } from "./trace";

/**
 * V5-13 (specs/generation-du-monde.md §12.4) — ce que la contrée rend à la
 * ville. Pur : la carte et ses liens, rien d'autre.
 */

/** À moins de tant de kilomètres de la côte, une ville est au bord de l'eau même sans port. */
const KM_DU_RIVAGE = 2;
/** La direction d'une voie se lit à cette distance de la ville : plus près, son premier coude trompe. */
const KM_DE_LA_VOIE = 4;
/** Deux voies plus proches que cela sortent par la même porte. */
const MEME_PORTE = 35;
/** Un fleuve dont l'entrée et la sortie se touchent presque ne traverse rien : on les écarte d'autant. */
const COUDE_MIN = 70;

/** Un filet de la carte (0,3) fait six mètres en ville, un grand fleuve (3) quarante-cinq. */
const metresDuFleuve = (largeur: number) => Math.round(6 + ((Math.min(3, Math.max(0.3, largeur)) - 0.3) / 2.7) * 39);

const direction = (de: PointKm, vers: PointKm) => directionDe(vers.x - de.x, vers.y - de.y);

function auSegment(p: PointKm, a: PointKm, b: PointKm): PointKm {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const l2 = dx * dx + dy * dy;
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2));
  return { x: a.x + t * dx, y: a.y + t * dy };
}

/** Le côté de l'eau : la moyenne des rives les plus proches, la plus proche comptant le plus. */
function coteDeLEau(monde: MondeDeLaContree, ville: PointKm & { cellule: number; port: boolean }): number | undefined {
  const chezElle = monde.cellules[ville.cellule];
  if (!chezElle) return undefined;
  const cellules = [chezElle, ...chezElle.aretes.map((a) => monde.cellules[a.voisine]!)];
  const rives = cellules
    .filter((c) => c.eau === CELL_WATER.land)
    .flatMap((c) => c.aretes.filter((a) => monde.cellules[a.voisine]!.eau !== CELL_WATER.land).map((a) => ({ genre: monde.cellules[a.voisine]!.eau, large: monde.cellules[a.voisine]!, pres: auSegment(ville, a.a, a.b) })))
    .map((r) => ({ ...r, km: Math.hypot(r.pres.x - ville.x, r.pres.y - ville.y) }))
    .sort((a, b) => a.km - b.km);
  const premiere = rives[0];
  if (!premiere || (!ville.port && premiere.km > KM_DU_RIVAGE)) return undefined;
  // Le même plan d'eau, à peine plus loin que la rive la plus proche : une ville sur une pointe regarde le large.
  let [x, y] = [0, 0];
  for (const r of rives) {
    if (r.genre !== premiere.genre || r.km > premiere.km * 1.5 + 1) continue;
    const vers = { x: r.large.x - ville.x, y: r.large.y - ville.y };
    const l = Math.hypot(vers.x, vers.y) || 1;
    x += vers.x / l / (r.km + 1);
    y += vers.y / l / (r.km + 1);
  }
  return x === 0 && y === 0 ? direction(ville, premiere.large) : directionDe(x, y);
}

function fleuveDe(geo: MapGeometryBlockData, monde: MondeDeLaContree, cellule: number, mer: number | undefined): SiteDeVille["river"] {
  const passe = geo.rivers.filter((r) => r.cells.includes(cellule)).sort((a, b) => b.width - a.width)[0];
  const ici = monde.cellules[cellule];
  if (!passe || !ici) return undefined;
  const k = passe.cells.indexOf(cellule);
  const [amont, aval] = [passe.cells[k - 1], passe.cells[k + 1]].map((c) => (c === undefined ? undefined : monde.cellules[c]));
  const oppose = (d: number) => (d + 180) % 360;
  const vient = amont ? direction(ici, amont) : undefined;
  const va = aval ? direction(ici, aval) : (mer ?? (vient === undefined ? undefined : oppose(vient)));
  if (va === undefined) return undefined;
  let from = vient ?? oppose(va);
  if (ecartDeDirection(from, va) < COUDE_MIN) {
    const plus = (va + COUDE_MIN) % 360;
    const moins = (va + 360 - COUDE_MIN) % 360;
    from = ecartDeDirection(from, plus) <= ecartDeDirection(from, moins) ? plus : moins;
  }
  return { from, to: va, width: metresDuFleuve(passe.width) };
}

/** Le point d'un tracé à `km` de son départ, ou son bout. */
function auKilometre(trace: readonly PointKm[], km: number): PointKm {
  let reste = km;
  for (let i = 1; i < trace.length; i++) {
    const [a, b] = [trace[i - 1]!, trace[i]!];
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    if (d >= reste && d > 0) return { x: a.x + ((b.x - a.x) * reste) / d, y: a.y + ((b.y - a.y) * reste) / d };
    reste -= d;
  }
  return trace[trace.length - 1]!;
}

function voiesDe(monde: MondeDeLaContree, liens: readonly LienDuMonde[], id: string): number[] {
  const siens = liens.filter((l) => l.kind !== "sea" && (l.a === id || l.b === id)).sort((a, b) => Number(a.kind !== "road") - Number(b.kind !== "road") || a.distanceKm - b.distanceKm);
  const directions: number[] = [];
  for (const l of siens) {
    const trace = monde.traceDuLien(l.a, l.b);
    if (!trace || trace.length < 2) continue;
    const depuis = l.a === id ? trace : [...trace].reverse();
    const d = direction(depuis[0]!, auKilometre(depuis, Math.min(KM_DE_LA_VOIE, l.distanceKm / 2)));
    if (directions.length < VOIES_DU_SITE_MAX && directions.every((x) => ecartDeDirection(x, d) >= MEME_PORTE)) directions.push(d);
  }
  return directions;
}

export function siteDeLaVille(geo: MapGeometryBlockData, monde: MondeDeLaContree, liens: readonly LienDuMonde[], id: string): SiteDeVille | null {
  const ville = monde.villes.get(id);
  if (!ville) return null;
  const sea = coteDeLEau(monde, ville);
  const river = fleuveDe(geo, monde, ville.cellule, sea);
  return { ...(sea !== undefined ? { sea } : {}), ...(river ? { river } : {}), roads: voiesDe(monde, liens, id) };
}

/** Le site de plusieurs villes, en une seule lecture de la carte ; une ville hors de la carte n'en a pas. */
export function sitesDesVilles(geometrie: MapGeometryBlockData, world: Pick<AbstractWorld, "seed" | "sites" | "links" | "travelLinks"> & Partial<Pick<AbstractWorld, "possibleLinks" | "terreLibre">>, ids: readonly string[]): Map<string, SiteDeVille> {
  const out = new Map<string, SiteDeVille>();
  if (ids.length === 0) return out;
  const geo = avecSesChemins(geometrie, world);
  const liens = world.travelLinks ?? world.links;
  const monde = indexerLaContree(geo, { seed: world.seed, sites: world.sites, links: liens });
  for (const id of ids) {
    const site = siteDeLaVille(geo, monde, liens, id);
    if (site) out.set(id, site);
  }
  return out;
}

const HUIT = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]] as const;
/** La rivière d'une case ordinaire de la contrée, en mètres. */
const METRES_D_UNE_RIVIERE = 8;

/** Le site d'un village ou d'un hameau : les chemins, les voies et l'eau des huit cases autour de la sienne. */
export function siteDeLHabitat(c: Contree, h: { i: number; j: number }): SiteDeVille {
  const autour = (vrai: (k: number) => boolean) =>
    HUIT.filter(([di, dj]) => {
      const p = { i: h.i + di, j: h.j + dj };
      return dansLeCadre(c.cadre, p) && vrai(rangDe(c.cadre, p.i, p.j));
    }).map(([di, dj]) => directionDe(di, dj));
  const roads: number[] = [];
  for (const d of autour((k) => c.voie[k] !== VOIE.aucune)) if (roads.length < VOIES_DU_SITE_MAX && roads.every((x) => ecartDeDirection(x, d) >= MEME_PORTE)) roads.push(d);
  const large = autour((k) => c.eau[k] === EAU.mer || c.eau[k] === EAU.lac).map(vecteurDe);
  const [x, y] = [large.reduce((s, v) => s + v.x, 0), large.reduce((s, v) => s + v.y, 0)];
  const cours = autour((k) => c.eau[k] === EAU.riviere);
  const from = cours[0];
  let river: SiteDeVille["river"];
  if (from !== undefined) {
    const to = cours.reduce((m, d) => (ecartDeDirection(d, from) > ecartDeDirection(m, from) ? d : m), from);
    // Une seule case d'eau : la rivière longe le village de ce côté.
    river = { ...(ecartDeDirection(from, to) >= COUDE_MIN ? { from, to } : { from: (from + 290) % 360, to: (from + 70) % 360 }), width: METRES_D_UNE_RIVIERE };
  }
  return { ...(Math.hypot(x, y) > 0.01 ? { sea: directionDe(x, y) } : {}), ...(river ? { river } : {}), roads };
}
