import { SeededRng } from "../dice/rng";
import type { SettlementWealth } from "../schemas/blocks/settlement";
import { slugify } from "../slug/slug";
import { deriveSeed } from "./seed";

/**
 * V3.2-122 (ADR 0132) — le plan d'un espace, en mètres, tiré à graine fixe.
 *
 * Une fonction PURE du gabarit de l'espace, de la pièce, de ses voisins, de
 * la richesse de la ville et d'une graine : rien n'est stocké, le même appel
 * redonne le même plan à chaque visite. Seules les retouches (V3.2-124)
 * seront gardées.
 *
 * Pas de cases : le plan rend des rectangles en mètres, comme le plan de
 * combat (ADR 0077). En interne, le tirage compte en demi-mètres entiers, ce
 * qui évite les erreurs d'arrondi et rend les chevauchements exacts.
 *
 * L'ordre du tirage :
 * 1. les dimensions, dans la plage du gabarit, jamais plus de 40 m ;
 * 2. une sortie par espace voisin, sur un bord, avec devant elle un passage
 *    de 1,5 m qui reste libre ;
 * 3. les repères que la page demande (`features` du bloc `rooms`) : le wiki
 *    l'emporte, ils passent avant tout le reste ;
 * 4. le mobilier du gabarit.
 * Un meuble n'est posé que si toutes les sorties restent reliées entre elles.
 */

export const MAX_SPACE_METRES = 40;
/** La largeur d'une sortie, et la profondeur du passage laissé libre devant elle. */
export const EXIT_METRES = 1.5;

/** L'abri qu'offre un meuble (ADR 0077, SRD : abri partiel, trois quarts, total). */
export const COVER_LEVELS = ["none", "half", "three_quarters", "total"] as const;
export type CoverLevel = (typeof COVER_LEVELS)[number];

export const SIDES = ["north", "east", "south", "west"] as const;
export type Side = (typeof SIDES)[number];

/** Un meuble possible d'un gabarit. `size.w` court le long du mur pour un meuble adossé. */
export interface FurnitureSpec {
  landmark: string;
  size: { w: number; d: number };
  blocksSight: boolean;
  cover: CoverLevel;
  /** Combien en poser, bornes comprises. Absent : exactement un. */
  count?: readonly [number, number];
  /** Adossé à un mur, ou n'importe où. Absent : n'importe où. */
  against?: "wall";
  /** Seulement dans une ville au moins aussi riche. */
  minWealth?: SettlementWealth;
  /**
   * Le repli du dessin (ADR 0133 §3) : un caractère et deux couleurs (encre,
   * fond), pour un genre de meuble qui n'a pas encore son image.
   */
  glyph?: FurnitureGlyph;
  /** Une source de lumière (cheminée, lanterne), en mètres, comme `light.bright` et `light.dim` (ADR 0078). */
  light?: FurnitureLight;
  /** V4-91 : un tas qu'on enjambe (bois, ordures, filets) : un terrain difficile, pas un obstacle (SRD : « gravats »). */
  difficult?: boolean;
}

export interface FurnitureGlyph {
  char: string;
  /** Couleurs en hexadécimal (`#rrggbb`). */
  ink: string;
  ground: string;
}

export interface FurnitureLight {
  bright: number;
  dim: number;
  /** V4-187 : une flamme nue (chandelle, chandelier), qu'un vent fort souffle ; une lanterne ou un âtre, non. */
  open?: boolean;
}

export interface SpaceTemplate {
  key: string;
  /** Plages de dimensions en mètres, bornes comprises. */
  width: readonly [number, number];
  depth: readonly [number, number];
  furniture: readonly FurnitureSpec[];
}

/** Une sortie demandée. V5-13 : son mur, sa place et l'escalier quand le bâtiment les dit ; sinon ils se tirent. */
export interface ExitInput {
  to: string;
  side?: Side;
  at?: number;
  stairs?: "up" | "down";
}

export interface SpacePlanInput {
  template: SpaceTemplate;
  /** L'identifiant de la pièce dans le bloc `rooms`. */
  roomId: string;
  /** Les espaces voisins : une autre pièce du lieu, ou dehors. */
  exits: readonly ExitInput[];
  /** V5-13 : les dimensions que donne le bâtiment, en mètres ; absentes, elles se tirent dans la fourchette du gabarit. */
  size?: { w: number; d: number };
  wealth: SettlementWealth;
  /** La graine du lieu, déjà dérivée de celle de la partie. */
  seed: number;
  /** Les repères que la page demande (`features` du bloc `rooms`). */
  features?: readonly string[];
}

export interface PlanExit {
  to: string;
  side: Side;
  /** Position le long du bord, en mètres, depuis le coin nord-ouest. */
  at: number;
  width: number;
  /** V5-13 : un escalier ; toutes les pièces d'un autre étage passent par le même. */
  stairs?: "up" | "down";
}

export interface PlanFurniture {
  /** Stable d'un tirage à l'autre : le repère et son rang (« une-table-2 »). */
  id: string;
  landmark: string;
  /** Coin nord-ouest, en mètres ; `w` le long de l'axe x, `d` le long de l'axe y. */
  x: number;
  y: number;
  w: number;
  d: number;
  blocksSight: boolean;
  cover: CoverLevel;
  glyph: FurnitureGlyph;
  light?: FurnitureLight;
  /** Brisé par une retouche (V3.2-124) : il reste au sol, sans abri ni masque. */
  broken?: boolean;
  /** V4-91 : on le traverse comme un terrain difficile (un tas, des gravats) au lieu de le contourner. */
  difficult?: boolean;
}

export interface SpacePlan {
  width: number;
  depth: number;
  exits: PlanExit[];
  furniture: PlanFurniture[];
  /** Les repères demandés (ou obligatoires) qui n'ont pas trouvé de place : le service les signale. */
  unplaced: string[];
}

/** Un repère demandé que le gabarit ne connaît pas : un objet d'un mètre, qui ne prétend à rien. */
const GENERIC_SIZE = { w: 1, d: 1 } as const;
/** Le caractère d'un meuble sans repli donné : la première lettre de son nom, article retiré. */
const DEFAULT_INK = "#8a7f6e";
const DEFAULT_GROUND = "#2b2620";

export function defaultGlyph(landmark: string): FurnitureGlyph {
  const words = landmark.trim().split(/[\s']+/).filter((w) => !/^(le|la|les|l|un|une|des|du|de)$/i.test(w));
  const first = (words[0] ?? landmark).trim().charAt(0) || "?";
  return { char: first.toLowerCase(), ink: DEFAULT_INK, ground: DEFAULT_GROUND };
}
const WEALTH_RANK: Record<SettlementWealth, number> = { modeste: 0, correcte: 1, reputee: 2 };
const ATTEMPTS = 40;

/** Demi-mètres entiers. */
const toUnits = (m: number) => Math.max(1, Math.round(m * 2));
const toMetres = (u: number) => u / 2;

interface Rect {
  x: number;
  y: number;
  w: number;
  d: number;
}

class Occupancy {
  private readonly cells: Uint8Array;
  constructor(readonly cols: number, readonly rows: number) {
    this.cells = new Uint8Array(cols * rows);
  }
  /** 0 libre, 1 meuble, 2 passage réservé devant une sortie. */
  get(c: number, r: number): number {
    return this.cells[r * this.cols + c] ?? 1;
  }
  fill(rect: Rect, value: number): void {
    for (let r = rect.y; r < rect.y + rect.d; r++) for (let c = rect.x; c < rect.x + rect.w; c++) this.cells[r * this.cols + c] = value;
  }
  isFree(rect: Rect): boolean {
    if (rect.x < 0 || rect.y < 0 || rect.x + rect.w > this.cols || rect.y + rect.d > this.rows) return false;
    for (let r = rect.y; r < rect.y + rect.d; r++) for (let c = rect.x; c < rect.x + rect.w; c++) if (this.get(c, r) !== 0) return false;
    return true;
  }
  /** Toutes les cases de départ se rejoignent-elles par des cases non meublées ? */
  connected(starts: readonly (readonly [number, number])[]): boolean {
    if (starts.length < 2) return true;
    const seen = new Uint8Array(this.cols * this.rows);
    const [c0, r0] = starts[0]!;
    const queue: number[] = [r0 * this.cols + c0];
    seen[queue[0]!] = 1;
    for (let i = 0; i < queue.length; i++) {
      const idx = queue[i]!;
      const c = idx % this.cols;
      const r = (idx - c) / this.cols;
      for (const [nc, nr] of [[c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]] as const) {
        if (nc < 0 || nr < 0 || nc >= this.cols || nr >= this.rows) continue;
        const n = nr * this.cols + nc;
        if (seen[n] || this.get(nc, nr) === 1) continue;
        seen[n] = 1;
        queue.push(n);
      }
    }
    return starts.every(([c, r]) => seen[r * this.cols + c] === 1);
  }
}

function between(rng: SeededRng, min: number, max: number): number {
  return max <= min ? min : min + rng.nextInt(max - min + 1);
}

function sideLength(side: Side, cols: number, rows: number): number {
  return side === "north" || side === "south" ? cols : rows;
}

/** Le passage réservé devant une sortie, en cases. */
function clearance(exit: { side: Side; at: number; width: number }, cols: number, rows: number): Rect {
  const depth = Math.min(toUnits(EXIT_METRES), exit.side === "north" || exit.side === "south" ? rows : cols);
  switch (exit.side) {
    case "north":
      return { x: exit.at, y: 0, w: exit.width, d: depth };
    case "south":
      return { x: exit.at, y: rows - depth, w: exit.width, d: depth };
    case "west":
      return { x: 0, y: exit.at, w: depth, d: exit.width };
    case "east":
      return { x: cols - depth, y: exit.at, w: depth, d: exit.width };
  }
}

interface PlacedExit {
  to: string;
  side: Side;
  at: number;
  width: number;
  stairs?: "up" | "down";
}

/** V5-13 : une sortie dont le bâtiment dit le mur ; la place libre de ce mur la plus proche de celle demandée. */
function onItsWall(rng: SeededRng, exit: ExitInput, placed: readonly PlacedExit[], cols: number, rows: number): PlacedExit | null {
  const { side } = exit;
  if (side === undefined) return null;
  const stairs = exit.stairs && placed.find((e) => e.stairs !== undefined);
  // Un seul escalier : qu'on monte ou qu'on descende, il part du même endroit.
  if (stairs) return { ...stairs, to: exit.to, stairs: exit.stairs };
  const len = sideLength(side, cols, rows);
  const width = Math.min(toUnits(EXIT_METRES), len);
  const wanted = exit.at === undefined ? rng.nextInt(len - width + 1) : Math.min(len - width, Math.max(0, Math.round(exit.at * 2)));
  const free = Array.from({ length: len - width + 1 }, (_, at) => at)
    .filter((at) => !placed.some((e) => e.side === side && at < e.at + e.width && e.at < at + width))
    .sort((a, b) => Math.abs(a - wanted) - Math.abs(b - wanted) || a - b);
  return free.length === 0 ? null : { to: exit.to, side, at: free[0]!, width, ...(exit.stairs ? { stairs: exit.stairs } : {}) };
}

function placeExits(rng: SeededRng, exits: readonly ExitInput[], cols: number, rows: number) {
  const placed: PlacedExit[] = [];
  const clashes = (side: Side, at: number, width: number) =>
    placed.some((e) => e.side === side && at < e.at + e.width && e.at < at + width);
  for (const exit of exits) {
    const { to } = exit;
    const given = onItsWall(rng, exit, placed, cols, rows);
    if (given) {
      placed.push(given);
      continue;
    }
    let done = false;
    for (let attempt = 0; attempt < ATTEMPTS && !done; attempt++) {
      const side = SIDES[rng.nextInt(SIDES.length)]!;
      const len = sideLength(side, cols, rows);
      const width = Math.min(toUnits(EXIT_METRES), len);
      const at = rng.nextInt(len - width + 1);
      if (!clashes(side, at, width)) {
        placed.push({ to, side, at, width });
        done = true;
      }
    }
    // Le hasard n'a rien trouvé : on balaie chaque bord dans l'ordre.
    for (const side of SIDES) {
      const len = sideLength(side, cols, rows);
      const width = Math.min(toUnits(EXIT_METRES), len);
      for (let at = 0; at + width <= len && !done; at++) {
        if (!clashes(side, at, width)) {
          placed.push({ to, side, at, width });
          done = true;
        }
      }
    }
    // Une pièce trop petite pour toutes ses portes : elles se partagent un bord, mieux que d'en perdre une.
    if (!done) placed.push({ to, side: "north", at: 0, width: Math.min(toUnits(EXIT_METRES), cols) });
  }
  return placed;
}

/** Un rectangle candidat pour un meuble, adossé ou libre. */
function candidate(rng: SeededRng, spec: { w: number; d: number; against?: "wall" }, cols: number, rows: number): Rect {
  if (spec.against === "wall") {
    const side = SIDES[rng.nextInt(SIDES.length)]!;
    const horizontal = side === "north" || side === "south";
    const w = horizontal ? spec.w : spec.d;
    const d = horizontal ? spec.d : spec.w;
    const x = side === "west" ? 0 : side === "east" ? cols - w : rng.nextInt(Math.max(1, cols - w + 1));
    const y = side === "north" ? 0 : side === "south" ? rows - d : rng.nextInt(Math.max(1, rows - d + 1));
    return { x, y, w, d };
  }
  const turned = rng.nextInt(2) === 1;
  const w = turned ? spec.d : spec.w;
  const d = turned ? spec.w : spec.d;
  return { x: rng.nextInt(Math.max(1, cols - w + 1)), y: rng.nextInt(Math.max(1, rows - d + 1)), w, d };
}

/** Les rectangles à essayer : `ATTEMPTS` tirés au hasard, puis, si `thorough`, toutes les positions dans l'ordre. */
function* candidates(rng: SeededRng, spec: { w: number; d: number; against?: "wall" }, cols: number, rows: number, thorough: boolean): Generator<Rect> {
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) yield candidate(rng, spec, cols, rows);
  if (!thorough) return;
  for (const [w, d] of [[spec.w, spec.d], [spec.d, spec.w]] as const) {
    for (let y = 0; y + d <= rows; y++) for (let x = 0; x + w <= cols; x++) yield { x, y, w, d };
  }
}

export function drawSpacePlan(input: SpacePlanInput): SpacePlan {
  const { template } = input;
  // `deriveSeed` refuse une graine invalide (RangeError).
  const rng = new SeededRng(deriveSeed(input.seed, "space-plan", template.key, input.roomId));
  const maxUnits = toUnits(MAX_SPACE_METRES);
  const dim = ([min, max]: readonly [number, number]) => {
    const lo = Math.min(toUnits(min), maxUnits);
    return between(rng, lo, Math.max(lo, Math.min(toUnits(max), maxUnits)));
  };
  const given = (m: number) => Math.min(maxUnits, toUnits(m));
  const cols = input.size ? given(input.size.w) : dim(template.width);
  const rows = input.size ? given(input.size.d) : dim(template.depth);

  const grid = new Occupancy(cols, rows);
  const exits = placeExits(rng, input.exits, cols, rows);
  for (const e of exits) grid.fill(clearance(e, cols, rows), 2);
  const starts = exits.map((e) => {
    const c = clearance(e, cols, rows);
    return [c.x, c.y] as const;
  });

  const furniture: PlanFurniture[] = [];
  const unplaced: string[] = [];
  const ranks = new Map<string, number>();

  /**
   * Pose un meuble. D'abord au hasard ; un meuble qui doit exister (`thorough` :
   * demandé par la page, ou obligatoire) essaie ensuite chaque position, dans
   * les deux sens, contre un mur ou non, avant d'être déclaré sans place.
   */
  const place = (landmark: string, spec: Omit<FurnitureSpec, "landmark" | "count" | "minWealth">, thorough: boolean): boolean => {
    const size = { w: toUnits(spec.size.w), d: toUnits(spec.size.d), against: spec.against };
    for (const rect of candidates(rng, size, cols, rows, thorough)) {
      if (!grid.isFree(rect)) continue;
      grid.fill(rect, 1);
      if (!grid.connected(starts)) {
        grid.fill(rect, 0);
        continue;
      }
      const slug = slugify(landmark) || "repere";
      const rank = (ranks.get(slug) ?? 0) + 1;
      ranks.set(slug, rank);
      furniture.push({
        id: `${slug}-${rank}`,
        landmark,
        x: toMetres(rect.x),
        y: toMetres(rect.y),
        w: toMetres(rect.w),
        d: toMetres(rect.d),
        blocksSight: spec.blocksSight,
        cover: spec.cover,
        glyph: spec.glyph ?? defaultGlyph(landmark),
        ...(spec.light ? { light: spec.light } : {}),
        ...(spec.difficult ? { difficult: true } : {}),
      });
      return true;
    }
    return false;
  };

  // Les repères que la page demande passent d'abord ; un repère connu du gabarit compte dans son nombre.
  const fromFeatures = new Map<FurnitureSpec, number>();
  for (const feature of input.features ?? []) {
    const spec = template.furniture.find((f) => slugify(f.landmark) === slugify(feature));
    const placed = spec
      ? place(spec.landmark, spec, true)
      : place(feature, { size: GENERIC_SIZE, blocksSight: false, cover: "none" }, true);
    if (!placed) unplaced.push(feature);
    else if (spec) fromFeatures.set(spec, (fromFeatures.get(spec) ?? 0) + 1);
  }

  // Le nombre de chaque meuble se tire d'abord ; les meubles obligatoires se posent avant les facultatifs,
  // pour qu'une table de plus ne prenne jamais la place du lit.
  const wanted = template.furniture
    .filter((spec) => !spec.minWealth || WEALTH_RANK[input.wealth] >= WEALTH_RANK[spec.minWealth])
    .map((spec) => {
      const [min, max] = spec.count ?? [1, 1];
      const already = fromFeatures.get(spec) ?? 0;
      return { spec, required: Math.max(0, min - already), optional: Math.max(0, between(rng, min, max) - Math.max(min, already)) };
    });
  for (const { spec, required } of wanted) {
    for (let i = 0; i < required; i++) if (!place(spec.landmark, spec, true)) unplaced.push(spec.landmark);
  }
  // Un meuble facultatif sans place est simplement absent.
  for (const { spec, optional } of wanted) for (let i = 0; i < optional; i++) place(spec.landmark, spec, false);

  return {
    width: toMetres(cols),
    depth: toMetres(rows),
    exits: exits.map((e) => ({ to: e.to, side: e.side, at: toMetres(e.at), width: toMetres(e.width), ...(e.stairs ? { stairs: e.stairs } : {}) })),
    furniture,
    unplaced,
  };
}
