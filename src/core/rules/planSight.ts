import { distance, type Point } from "./geometry";
import { dansLeFaisceau, type Lighting, type LightSource } from "./perception";
import type { SpacePlan } from "../worldgen/spacePlan";

/**
 * V3.2-139 (ADR 0132, ADR 0133) — la lumière et la ligne de vue sur la trame
 * d'un plan d'espace, en fonctions PURES. Une seule source de vérité pour le
 * dessin du plan (V3.2-140) et pour la perception d'un indice (V3.2-126).
 *
 * La trame est faite de cases de 1,5 m, numérotées ligne par ligne depuis le
 * coin nord-ouest (`index = row * cols + col`). Les positions restent des
 * points en mètres (ADR 0077) : la trame ne sert qu'à mesurer la vue et la
 * lumière, et à les dessiner.
 *
 * Ligne de vue : un segment du point de départ au centre de la case visée,
 * échantillonné tous les 25 cm (six points par case) ; il est coupé s'il traverse une
 * case opaque autre que celle de départ et celle visée (on voit l'armoire,
 * pas ce qu'elle cache). Une case est opaque quand un meuble qui bloque la vue,
 * non brisé, couvre son centre ; un meuble trop petit pour couvrir un centre
 * rend opaque la case où il se trouve. Les murs sont le bord du plan.
 *
 * Lumière : la plus vive de l'ambiante et des sources (une source n'assombrit
 * jamais, comme `lightAt`) ; une source n'éclaire que les cases qu'elle « voit ».
 */

export const SIGHT_CELL_METRES = 1.5;

/** Les niveaux de lumière d'une case, ordonnés : on peut les comparer et les agrandir en image. */
export const LIGHT_LEVEL: Readonly<Record<Lighting, number>> = { dark: 0, dim: 1, bright: 2 };

/** Le jour qui entre par une porte donnant dehors, en mètres depuis le seuil. */
const DAYLIGHT_BY_DOOR: Readonly<Record<Exclude<Lighting, "dark">, { bright: number; dim: number }>> = {
  bright: { bright: 3, dim: 3 },
  dim: { bright: 0, dim: 3 },
};

/** Le pas d'échantillonnage du segment : six points par case. */
const SAMPLE_METRES = 0.25;
const EPS = 1e-9;

export interface PlanCells {
  cols: number;
  rows: number;
}

export function planCells(plan: Pick<SpacePlan, "width" | "depth">): PlanCells {
  return {
    cols: Math.max(1, Math.ceil(plan.width / SIGHT_CELL_METRES - EPS)),
    rows: Math.max(1, Math.ceil(plan.depth / SIGHT_CELL_METRES - EPS)),
  };
}

/** La case d'un point, ou `null` hors du plan. Le bord est ou sud compte dans la dernière case. */
export function cellOf(plan: Pick<SpacePlan, "width" | "depth">, p: Point): number | null {
  if (p.x < -EPS || p.y < -EPS || p.x > plan.width + EPS || p.y > plan.depth + EPS) return null;
  const { cols, rows } = planCells(plan);
  const col = Math.min(cols - 1, Math.max(0, Math.floor(p.x / SIGHT_CELL_METRES)));
  const row = Math.min(rows - 1, Math.max(0, Math.floor(p.y / SIGHT_CELL_METRES)));
  return row * cols + col;
}

export function cellCenter(plan: Pick<SpacePlan, "width" | "depth">, index: number): Point {
  const { cols } = planCells(plan);
  return { x: ((index % cols) + 0.5) * SIGHT_CELL_METRES, y: (Math.floor(index / cols) + 0.5) * SIGHT_CELL_METRES };
}

/** Les cases opaques du plan (1 = bloque la vue). */
function opaqueCells(plan: SpacePlan): Uint8Array {
  const { cols, rows } = planCells(plan);
  const opaque = new Uint8Array(cols * rows);
  for (const f of plan.furniture) {
    if (!f.blocksSight || f.broken) continue;
    let marked = false;
    for (let i = 0; i < opaque.length; i++) {
      const c = cellCenter(plan, i);
      if (c.x >= f.x - EPS && c.x < f.x + f.w - EPS && c.y >= f.y - EPS && c.y < f.y + f.d - EPS) {
        opaque[i] = 1;
        marked = true;
      }
    }
    if (!marked) {
      const own = cellOf(plan, { x: f.x + f.w / 2, y: f.y + f.d / 2 });
      if (own !== null) opaque[own] = 1;
    }
  }
  return opaque;
}

/** La trame, calculée une fois par appel : les boucles chaudes n'appellent plus `planCells`. */
interface Grid {
  cols: number;
  rows: number;
  width: number;
  depth: number;
}

function gridOf(plan: SpacePlan): Grid {
  return { ...planCells(plan), width: plan.width, depth: plan.depth };
}

/** `cellOf` sans revérifier les bornes : le point est sur le segment entre deux points du plan. */
function cellAt(g: Grid, x: number, y: number): number {
  const col = Math.min(g.cols - 1, Math.max(0, Math.floor(x / SIGHT_CELL_METRES)));
  const row = Math.min(g.rows - 1, Math.max(0, Math.floor(y / SIGHT_CELL_METRES)));
  return row * g.cols + col;
}

function clearLine(g: Grid, opaque: Uint8Array, from: Point, fromCell: number, target: number): boolean {
  if (target === fromCell) return true;
  const tx = ((target % g.cols) + 0.5) * SIGHT_CELL_METRES;
  const ty = (Math.floor(target / g.cols) + 0.5) * SIGHT_CELL_METRES;
  const steps = Math.max(1, Math.ceil(Math.hypot(tx - from.x, ty - from.y) / SAMPLE_METRES));
  const dx = (tx - from.x) / steps;
  const dy = (ty - from.y) / steps;
  for (let s = 1; s < steps; s++) {
    const c = cellAt(g, from.x + dx * s, from.y + dy * s);
    if (c !== fromCell && c !== target && opaque[c]) return false;
  }
  return true;
}

function sightWith(plan: SpacePlan, opaque: Uint8Array, from: Point, range: number | undefined): Set<number> {
  const seen = new Set<number>();
  const fromCell = cellOf(plan, from);
  if (fromCell === null) return seen;
  const g = gridOf(plan);
  for (let i = 0; i < opaque.length; i++) {
    if (range !== undefined) {
      const cx = ((i % g.cols) + 0.5) * SIGHT_CELL_METRES;
      const cy = (Math.floor(i / g.cols) + 0.5) * SIGHT_CELL_METRES;
      if (Math.hypot(cx - from.x, cy - from.y) > range + EPS) continue;
    }
    if (clearLine(g, opaque, from, fromCell, i)) seen.add(i);
  }
  return seen;
}

/** Les cases en ligne de vue depuis un point, bornées à `range` mètres si donné. Hors du plan : aucune. */
export function planSight(plan: SpacePlan, from: Point, opts: { range?: number } = {}): Set<number> {
  return sightWith(plan, opaqueCells(plan), from, opts.range);
}

export interface PlanLightInput {
  ambient: Lighting;
  /** Les lumières portées (une torche, un sort de Lumière), posées où sont ceux qui les tiennent. */
  carried?: readonly LightSource[];
  /** La lumière du dehors ; elle entre par les sorties qui y donnent. */
  daylight?: Lighting;
  /** Les sorties qui donnent dehors, par leur `to`. Par défaut : « dehors ». */
  outside?: readonly string[];
}

export interface PlanLight extends PlanCells {
  /** Un niveau (`LIGHT_LEVEL`) par case, ligne par ligne : `light[row * cols + col]`. */
  light: number[];
}

function doorPoint(plan: SpacePlan, e: SpacePlan["exits"][number]): Point {
  const mid = e.at + e.width / 2;
  switch (e.side) {
    case "north": return { x: mid, y: 0 };
    case "south": return { x: mid, y: plan.depth };
    case "west": return { x: 0, y: mid };
    case "east": return { x: plan.width, y: mid };
  }
}

/** La lumière de chaque case du plan. */
export function planLight(plan: SpacePlan, input: PlanLightInput): PlanLight {
  const { cols, rows } = planCells(plan);
  const light = new Array<number>(cols * rows).fill(LIGHT_LEVEL[input.ambient]);
  const opaque = opaqueCells(plan);

  const sources: LightSource[] = [];
  for (const f of plan.furniture) {
    if (f.light && !f.broken) sources.push({ pos: { x: f.x + f.w / 2, y: f.y + f.d / 2 }, ...f.light });
  }
  sources.push(...(input.carried ?? []));
  if (input.daylight && input.daylight !== "dark") {
    const outside = new Set(input.outside ?? ["dehors"]);
    const reach = DAYLIGHT_BY_DOOR[input.daylight];
    for (const e of plan.exits) if (outside.has(e.to)) sources.push({ pos: doorPoint(plan, e), ...reach });
  }

  for (const s of sources) {
    for (const i of sightWith(plan, opaque, s.pos, s.bright + s.dim)) {
      // V4-187 : une lanterne sourde tournée n'éclaire que son cône.
      if (s.vers !== undefined && !dansLeFaisceau(s, cellCenter(plan, i))) continue;
      const d = distance(s.pos, cellCenter(plan, i));
      const here = d <= s.bright + EPS ? LIGHT_LEVEL.bright : LIGHT_LEVEL.dim;
      if (here > light[i]!) light[i] = here;
    }
  }
  return { cols, rows, light };
}
