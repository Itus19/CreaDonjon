import { distance, type Point } from "./geometry";
import { cellCenter, cellOf, LIGHT_LEVEL, planCells, SIGHT_CELL_METRES, type PlanLight } from "./planSight";
import type { RoomExposure } from "../schemas/blocks/rooms";
import type { FurnitureGlyph, Side, SpacePlan } from "../worldgen/spacePlan";

/**
 * V3.2-140 (ADR 0133) — ce que le client reçoit du plan de la pièce : les
 * cases que le personnage voit maintenant, et rien d'autre (règle absolue 5).
 *
 * Fonction PURE. Une case est vue quand elle est en ligne de vue
 * (`planSight`) et éclairée, ou sombre mais à portée de la vision dans le
 * noir (elle se montre alors comme en lumière faible). La case du personnage
 * est toujours vue : il sait où il se tient.
 *
 * Un meuble part s'il touche une case vue ; un présent, si sa case est vue.
 * Une sortie part avec sa place et un seul fait : elle donne dehors ou non.
 * Où elle mène (l'identifiant d'une pièce du wiki, parfois secrète) reste au
 * serveur.
 *
 * Les cases vues autrefois (le souvenir) ne sont pas renvoyées : le client
 * les a déjà reçues, sans rien de neuf, et les garde sans leurs occupants.
 */

export interface PlanViewPersonInput {
  id: string;
  name: string;
  kind: "pc" | "present" | "sketch";
  at: Point;
}

export interface PlanViewInput {
  plan: SpacePlan;
  /** La place du personnage ; `null` s'il n'est pas encore posé dans ce plan. */
  from: Point | null;
  light: PlanLight;
  sight: ReadonlySet<number>;
  /** En mètres ; 0 sans vision dans le noir. */
  darkvision: number;
  people: readonly PlanViewPersonInput[];
  exposure: RoomExposure;
  /** Les sorties qui donnent dehors, par leur `to`. Par défaut : « dehors ». */
  outside?: readonly string[];
  /** V4-180 : ce qui est tombé au sol (Injonction « Lâche »), là où c'est tombé. */
  ground?: readonly { id: string; label: string; at: Point }[];
}

export interface PlanViewGround {
  id: string;
  label: string;
  x: number;
  y: number;
}

export interface PlanViewFurniture {
  id: string;
  landmark: string;
  x: number;
  y: number;
  w: number;
  d: number;
  glyph: FurnitureGlyph;
  /** Une source de lumière (cheminée, lanterne) : le dessin peut y poser une lueur. */
  lit?: true;
  broken?: true;
}

export interface PlanViewExit {
  side: Side;
  at: number;
  width: number;
  outside: boolean;
  /** V5-13 : un escalier vers un autre étage. */
  stairs?: true;
}

export interface PlanViewPerson {
  id: string;
  name: string;
  kind: "pc" | "present" | "sketch";
  x: number;
  y: number;
}

export interface PlanView {
  width: number;
  depth: number;
  cols: number;
  rows: number;
  /** Le côté d'une case, en mètres. */
  cell: number;
  /** Les cases vues maintenant, triées (`index = row * cols + col`). */
  cells: number[];
  /** Le niveau de lumière de chaque case de `cells`, dans le même ordre. */
  light: number[];
  exits: PlanViewExit[];
  furniture: PlanViewFurniture[];
  people: PlanViewPerson[];
  /** V4-180 : les objets au sol des cases vues. */
  ground?: PlanViewGround[];
  exposure: RoomExposure;
}

const EPS = 1e-9;

/** Les cases qu'un rectangle touche (avec une aire, pas seulement un bord). */
function cellsUnder(plan: Pick<SpacePlan, "width" | "depth">, r: { x: number; y: number; w: number; d: number }): number[] {
  const { cols, rows } = planCells(plan);
  const c0 = Math.max(0, Math.floor((r.x + EPS) / SIGHT_CELL_METRES));
  const c1 = Math.min(cols - 1, Math.floor((r.x + r.w - EPS) / SIGHT_CELL_METRES));
  const r0 = Math.max(0, Math.floor((r.y + EPS) / SIGHT_CELL_METRES));
  const r1 = Math.min(rows - 1, Math.floor((r.y + r.d - EPS) / SIGHT_CELL_METRES));
  const out: number[] = [];
  for (let row = r0; row <= r1; row++) for (let col = c0; col <= c1; col++) out.push(row * cols + col);
  return out;
}

/** Les cases le long du bord qui portent une sortie. */
function exitCells(plan: SpacePlan, e: SpacePlan["exits"][number]): number[] {
  const along = { x: e.at, y: e.at, w: e.width, d: e.width };
  switch (e.side) {
    case "north": return cellsUnder(plan, { ...along, y: 0, d: EPS * 10 });
    case "south": return cellsUnder(plan, { ...along, y: plan.depth - EPS * 10, d: EPS * 10 });
    case "west": return cellsUnder(plan, { ...along, x: 0, w: EPS * 10 });
    case "east": return cellsUnder(plan, { ...along, x: plan.width - EPS * 10, w: EPS * 10 });
  }
}

export function planViewOf(input: PlanViewInput): PlanView {
  const { plan } = input;
  const { cols, rows } = planCells(plan);
  const fromCell = input.from ? cellOf(plan, input.from) : null;

  const shown = new Map<number, number>();
  for (const i of input.sight) {
    const lit = input.light.light[i] ?? LIGHT_LEVEL.dark;
    if (lit > LIGHT_LEVEL.dark) shown.set(i, lit);
    else if (input.from && input.darkvision > 0 && distance(input.from, cellCenter(plan, i)) <= input.darkvision + EPS) shown.set(i, LIGHT_LEVEL.dim);
  }
  if (fromCell !== null && !shown.has(fromCell)) shown.set(fromCell, Math.max(LIGHT_LEVEL.dim, input.light.light[fromCell] ?? 0));

  const cells = [...shown.keys()].sort((a, b) => a - b);
  const seen = (i: number) => shown.has(i);
  const outside = new Set(input.outside ?? ["dehors"]);

  const furniture: PlanViewFurniture[] = plan.furniture
    .filter((f) => cellsUnder(plan, f).some(seen))
    .map((f) => ({
      id: f.id,
      landmark: f.landmark,
      x: f.x,
      y: f.y,
      w: f.w,
      d: f.d,
      glyph: f.glyph,
      ...(f.light ? { lit: true as const } : {}),
      ...(f.broken ? { broken: true as const } : {}),
    }));

  const exits: PlanViewExit[] = plan.exits
    .filter((e) => exitCells(plan, e).some(seen))
    .map((e) => ({ side: e.side, at: e.at, width: e.width, outside: outside.has(e.to), ...(e.stairs ? { stairs: true as const } : {}) }));

  const people: PlanViewPerson[] = input.people
    .filter((p) => {
      if (p.kind === "pc") return true;
      const c = cellOf(plan, p.at);
      return c !== null && seen(c);
    })
    .map((p) => ({ id: p.id, name: p.name, kind: p.kind, x: p.at.x, y: p.at.y }));

  const ground: PlanViewGround[] = (input.ground ?? [])
    .filter((o) => {
      const c = cellOf(plan, o.at);
      return c !== null && seen(c);
    })
    .map((o) => ({ id: o.id, label: o.label, x: o.at.x, y: o.at.y }));

  return {
    width: plan.width,
    depth: plan.depth,
    cols,
    rows,
    cell: SIGHT_CELL_METRES,
    cells,
    light: cells.map((i) => shown.get(i)!),
    exits,
    furniture,
    people,
    ground,
    exposure: input.exposure,
  };
}
