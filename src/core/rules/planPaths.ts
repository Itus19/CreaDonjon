import { distance, type Point } from "./geometry";
import { PLACE_STEP_METRES } from "./scenePositions";
import type { SpacePlan } from "../worldgen/spacePlan";

/**
 * V3.2-127 (ADR 0132) — la distance à pied sur un plan d'espace, en fonction
 * PURE : on contourne les meubles au lieu de les traverser. La trame est celle
 * des places (un demi-mètre) ; on va d'une case à ses huit voisines, en
 * diagonale seulement si les deux cases qu'elle frôle sont libres (pas de coin
 * de comptoir coupé). Les créatures ne barrent pas le passage : on ne peut
 * seulement pas s'arrêter sur leur place (`freePlaces`).
 *
 * Coût : un Dijkstra sur quelques centaines de cases (une pièce de 20 × 10 m
 * en compte 800), une fois par déplacement.
 */

const STEP = PLACE_STEP_METRES;
const DIAG = STEP * Math.SQRT2;

/** Le Dijkstra sur la trame des places depuis `from` : distances et prédécesseurs par case. */
function parcours(plan: SpacePlan, from: Point) {
  const cols = Math.max(1, Math.ceil(plan.width / STEP));
  const rows = Math.max(1, Math.ceil(plan.depth / STEP));
  const blocked = new Uint8Array(cols * rows);
  // On peut partir d'un meuble (monté sur la table) : celui où l'on se tient ne barre rien, on en descend.
  const obstacles = plan.furniture.filter((f) => !(from.x > f.x && from.x < f.x + f.w && from.y > f.y && from.y < f.y + f.d));
  for (let r = 0; r < rows; r++) {
    const y = (r + 0.5) * STEP;
    for (let c = 0; c < cols; c++) {
      const x = (c + 0.5) * STEP;
      if (obstacles.some((f) => x > f.x && x < f.x + f.w && y > f.y && y < f.y + f.d)) blocked[r * cols + c] = 1;
    }
  }
  const cellOf = (p: Point) => {
    const c = Math.min(cols - 1, Math.max(0, Math.floor(p.x / STEP)));
    const r = Math.min(rows - 1, Math.max(0, Math.floor(p.y / STEP)));
    return r * cols + c;
  };
  const center = (i: number): Point => ({ x: ((i % cols) + 0.5) * STEP, y: (Math.floor(i / cols) + 0.5) * STEP });

  const dist = new Float64Array(cols * rows).fill(Number.POSITIVE_INFINITY);
  const prev = new Int32Array(cols * rows).fill(-1);
  const start = cellOf(from);
  blocked[start] = 0;
  dist[start] = distance(from, center(start));
  const heap = new MinHeap();
  heap.push(start, dist[start]!);
  while (heap.size > 0) {
    const [i, d] = heap.pop();
    if (d > dist[i]!) continue;
    const c = i % cols;
    const r = Math.floor(i / cols);
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const nc = c + dc;
        const nr = r + dr;
        if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
        const j = nr * cols + nc;
        if (blocked[j]) continue;
        if (dr !== 0 && dc !== 0 && (blocked[r * cols + nc] || blocked[nr * cols + c])) continue;
        const nd = d + (dr !== 0 && dc !== 0 ? DIAG : STEP);
        if (nd < dist[j]!) {
          dist[j] = nd;
          prev[j] = i;
          heap.push(j, nd);
        }
      }
    }
  }
  return { dist, prev, start, cellOf, center };
}

/** Les distances à pied depuis `from` : une fonction qui rend celle d'un point du plan, `Infinity` s'il est hors d'atteinte. */
export function walkDistances(plan: SpacePlan, from: Point): (p: Point) => number {
  const { dist, cellOf, center } = parcours(plan, from);
  return (p: Point) => {
    const i = cellOf(p);
    const d = dist[i]!;
    return d === Number.POSITIVE_INFINITY ? d : d + distance(center(i), p);
  };
}

/**
 * V4-65 — le tracé du plus court chemin à pied de `from` à `to` : le départ,
 * le centre de chaque case traversée, l'arrivée. Hors d'atteinte : la ligne
 * droite, faute de mieux. Sert à savoir par où un pas passe (l'allonge qu'il
 * quitte), pas seulement où il finit.
 */
export function walkPath(plan: SpacePlan, from: Point, to: Point): Point[] {
  const { dist, prev, start, cellOf, center } = parcours(plan, from);
  const fin = cellOf(to);
  if (dist[fin] === Number.POSITIVE_INFINITY) return [from, to];
  const cases: Point[] = [];
  for (let i = prev[fin]!; i !== -1 && i !== start; i = prev[i]!) cases.push(center(i));
  return [from, ...cases.reverse(), to];
}

/** Un tas binaire minimal (indice de case, distance). */
class MinHeap {
  private ids: number[] = [];
  private keys: number[] = [];
  get size(): number {
    return this.ids.length;
  }
  push(id: number, key: number): void {
    this.ids.push(id);
    this.keys.push(key);
    let i = this.ids.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.keys[parent]! <= key) break;
      this.swap(i, parent);
      i = parent;
    }
  }
  pop(): [number, number] {
    const top: [number, number] = [this.ids[0]!, this.keys[0]!];
    const lastId = this.ids.pop()!;
    const lastKey = this.keys.pop()!;
    if (this.ids.length > 0) {
      this.ids[0] = lastId;
      this.keys[0] = lastKey;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < this.ids.length && this.keys[l]! < this.keys[m]!) m = l;
        if (r < this.ids.length && this.keys[r]! < this.keys[m]!) m = r;
        if (m === i) break;
        this.swap(i, m);
        i = m;
      }
    }
    return top;
  }
  private swap(a: number, b: number): void {
    [this.ids[a], this.ids[b]] = [this.ids[b]!, this.ids[a]!];
    [this.keys[a], this.keys[b]] = [this.keys[b]!, this.keys[a]!];
  }
}
