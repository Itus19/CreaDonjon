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

/**
 * V4-91 — ce que coûte la marche sur le plan, au-delà de la distance. Sans
 * rien, un mètre coûte un mètre et seuls les meubles barrent le passage.
 */
export interface TerrainDuPlan {
  /** Le facteur du terrain en un point (1 ordinaire, 2 difficile, plus pour un mur lent) ; le plus fort l'emporte sur celui des meubles. */
  facteur?: (p: Point) => number;
  /** Les mètres de plus par mètre de l'allure (grimper, ramper, traîner : `surcoutDeLAllure`), ajoutés au facteur. */
  surcout?: number;
  /** Des points qu'on ne traverse pas, en plus des meubles (l'espace d'un ennemi, `peutTraverser`). */
  bloque?: (p: Point) => boolean;
  /** V4-258 : les meubles ne l'arrêtent pas, il les traverse à double coût (une créature intangible). */
  traverseLesMeubles?: true;
}

/** Le facteur de terrain d'un meuble qu'on enjambe (un tas, des gravats) : un terrain difficile, pas un obstacle. */
const FACTEUR_MEUBLE_DIFFICILE = 2;

const dans = (p: Point, f: { x: number; y: number; w: number; d: number }) => p.x > f.x && p.x < f.x + f.w && p.y > f.y && p.y < f.y + f.d;

/**
 * Le Dijkstra sur la trame des places depuis `from` : coûts et prédécesseurs
 * par case. Entrer dans une case coûte sa longueur fois son facteur (SRD,
 * « Entrer dans une case » : une case de terrain difficile en coûte deux).
 */
function parcours(plan: SpacePlan, from: Point, terrain?: TerrainDuPlan) {
  const cols = Math.max(1, Math.ceil(plan.width / STEP));
  const rows = Math.max(1, Math.ceil(plan.depth / STEP));
  const blocked = new Uint8Array(cols * rows);
  const facteurs = new Float64Array(cols * rows).fill(1);
  // On peut partir d'un meuble (monté sur la table) : celui où l'on se tient ne barre rien, on en descend.
  const obstacles = terrain?.traverseLesMeubles ? [] : plan.furniture.filter((f) => !f.difficult && !f.broken && !dans(from, f));
  // Un tas, ou un meuble brisé (ses débris) : on le traverse, à double coût.
  const enjambes = plan.furniture.filter((f) => f.difficult || f.broken || terrain?.traverseLesMeubles);
  const surcout = Math.max(0, terrain?.surcout ?? 0);
  for (let r = 0; r < rows; r++) {
    const y = (r + 0.5) * STEP;
    for (let c = 0; c < cols; c++) {
      const x = (c + 0.5) * STEP;
      const p = { x, y };
      if (obstacles.some((f) => dans(p, f)) || terrain?.bloque?.(p)) blocked[r * cols + c] = 1;
      const meuble = enjambes.some((f) => dans(p, f)) ? FACTEUR_MEUBLE_DIFFICILE : 1;
      facteurs[r * cols + c] = Math.max(1, meuble, terrain?.facteur?.(p) ?? 1) + surcout;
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
  dist[start] = distance(from, center(start)) * facteurs[start]!;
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
        const nd = d + (dr !== 0 && dc !== 0 ? DIAG : STEP) * facteurs[j]!;
        if (nd < dist[j]!) {
          dist[j] = nd;
          prev[j] = i;
          heap.push(j, nd);
        }
      }
    }
  }
  return { dist, prev, start, cellOf, center, facteurs };
}

/**
 * Les distances à pied depuis `from` : une fonction qui rend celle d'un point du plan, `Infinity` s'il est hors d'atteinte.
 * V4-91 : avec un `terrain`, c'est le COÛT en mouvement (terrain difficile, allure), plus la seule distance.
 */
export function walkDistances(plan: SpacePlan, from: Point, terrain?: TerrainDuPlan): (p: Point) => number {
  const { dist, cellOf, center, facteurs } = parcours(plan, from, terrain);
  return (p: Point) => {
    const i = cellOf(p);
    const d = dist[i]!;
    return d === Number.POSITIVE_INFINITY ? d : d + distance(center(i), p) * facteurs[i]!;
  };
}

/**
 * V4-65 — le tracé du plus court chemin à pied de `from` à `to` : le départ,
 * le centre de chaque case traversée, l'arrivée. Hors d'atteinte : la ligne
 * droite, faute de mieux. Sert à savoir par où un pas passe (l'allonge qu'il
 * quitte), pas seulement où il finit.
 */
export function walkPath(plan: SpacePlan, from: Point, to: Point, terrain?: TerrainDuPlan): Point[] {
  const { dist, prev, start, cellOf, center } = parcours(plan, from, terrain);
  const fin = cellOf(to);
  if (dist[fin] === Number.POSITIVE_INFINITY) return [from, to];
  const cases: Point[] = [];
  for (let i = prev[fin]!; i !== -1 && i !== start; i = prev[i]!) cases.push(center(i));
  return [from, ...cases.reverse(), to];
}

/** Un tas binaire minimal (indice de case, distance). */
/** V4-91 — la longueur d'un tracé (`walkPath`), en mètres. */
export function longueurDuTrace(trace: readonly Point[]): number {
  let n = 0;
  for (let i = 1; i < trace.length; i++) n += distance(trace[i - 1]!, trace[i]!);
  return Math.round(n * 10) / 10;
}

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
