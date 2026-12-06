// Porté de TownGeneratorOS de Watabou (https://github.com/watabou/TownGeneratorOS),
// sous licence GPL-3.0 : `geom/Polygon.hx`. Voir NOTICE.md.
import { cross, intersectLines } from "./geomUtils";
import { Pt } from "./point";
import { last, remove, sign } from "./tableaux";

/**
 * Un polygone : la liste de ses sommets, PARTAGÉS avec ses voisins (voir
 * `Pt`). Les fonctions qui rendent un nouveau polygone gardent les mêmes
 * sommets quand l'original les garde (`slice`, copie de tableau), comme le
 * code d'origine.
 */
export type Polygon = Pt[];

const DELTA = 0.000001;

export function copy(p: readonly Pt[]): Polygon {
  return p.slice();
}

export function setAll(p: Polygon, q: readonly Pt[]): void {
  for (let i = 0; i < q.length; i++) p[i]!.set(q[i]!);
}

export function square(p: readonly Pt[]): number {
  let v1 = last(p);
  let v2 = p[0]!;
  let s = v1.x * v2.y - v2.x * v1.y;
  for (let i = 1; i < p.length; i++) {
    v1 = v2;
    v2 = p[i]!;
    s += v1.x * v2.y - v2.x * v1.y;
  }
  return s * 0.5;
}

export function forEdge(p: readonly Pt[], f: (v0: Pt, v1: Pt) => void): void {
  const len = p.length;
  for (let i = 0; i < len; i++) f(p[i]!, p[(i + 1) % len]!);
}

/** Comme `forEdge`, sans l'arête du dernier sommet au premier. */
export function forSegment(p: readonly Pt[], f: (v0: Pt, v1: Pt) => void): void {
  for (let i = 0; i < p.length - 1; i++) f(p[i]!, p[i + 1]!);
}

export function perimeter(p: readonly Pt[]): number {
  let len = 0;
  forEdge(p, (v0, v1) => {
    len += Pt.distance(v0, v1);
  });
  return len;
}

/** 1 pour un cercle, 0,79 pour un carré, 0,60 pour un triangle. */
export function compactness(p: readonly Pt[]): number {
  const per = perimeter(p);
  return (4 * Math.PI * square(p)) / (per * per);
}

/** Une approximation rapide du centroïde : la moyenne des sommets. */
export function center(p: readonly Pt[]): Pt {
  const c = new Pt();
  for (const v of p) c.addEq(v);
  c.scaleEq(1 / p.length);
  return c;
}

export function centroid(p: readonly Pt[]): Pt {
  let x = 0;
  let y = 0;
  let a = 0;
  forEdge(p, (v0, v1) => {
    const f = cross(v0.x, v0.y, v1.x, v1.y);
    a += f;
    x += (v0.x + v1.x) * f;
    y += (v0.y + v1.y) * f;
  });
  const s6 = 1 / (3 * a);
  return new Pt(s6 * x, s6 * y);
}

export function contains(p: readonly Pt[], v: Pt): boolean {
  return p.indexOf(v) !== -1;
}

export function offset(p: readonly Pt[], d: Pt): void {
  for (const v of p) v.offset(d.x, d.y);
}

export function rotate(p: readonly Pt[], a: number): void {
  const cosA = Math.cos(a);
  const sinA = Math.sin(a);
  for (const v of p) v.setTo(v.x * cosA - v.y * sinA, v.y * cosA + v.x * sinA);
}

export function next(p: readonly Pt[], a: Pt): Pt {
  return p[(p.indexOf(a) + 1) % p.length]!;
}

export function prev(p: readonly Pt[], a: Pt): Pt {
  return p[(p.indexOf(a) + p.length - 1) % p.length]!;
}

export function vector(p: readonly Pt[], v: Pt): Pt {
  return next(p, v).subtract(v);
}

export function vectori(p: readonly Pt[], i: number): Pt {
  return p[i === p.length - 1 ? 0 : i + 1]!.subtract(p[i]!);
}

export function isConvexVertexi(p: readonly Pt[], i: number): boolean {
  const len = p.length;
  const v0 = p[(i + len - 1) % len]!;
  const v1 = p[i]!;
  const v2 = p[(i + 1) % len]!;
  return cross(v1.x - v0.x, v1.y - v0.y, v2.x - v1.x, v2.y - v1.y) > 0;
}

export function isConvexVertex(p: readonly Pt[], v1: Pt): boolean {
  const v0 = prev(p, v1);
  const v2 = next(p, v1);
  return cross(v1.x - v0.x, v1.y - v0.y, v2.x - v1.x, v2.y - v1.y) > 0;
}

export function isConvex(p: readonly Pt[]): boolean {
  for (const v of p) if (!isConvexVertex(p, v)) return false;
  return true;
}

export function smoothVertexi(p: readonly Pt[], i: number, f = 1.0): Pt {
  const v = p[i]!;
  const len = p.length;
  const pr = p[(i + len - 1) % len]!;
  const nx = p[(i + 1) % len]!;
  return new Pt((pr.x + v.x * f + nx.x) / (2 + f), (pr.y + v.y * f + nx.y) / (2 + f));
}

export function smoothVertex(p: readonly Pt[], v: Pt, f = 1.0): Pt {
  const pr = prev(p, v);
  const nx = next(p, v);
  return new Pt(pr.x + v.x * f + nx.x, pr.y + v.y * f + nx.y).scale(1 / (2 + f));
}

/**
 * La distance d'un point au PREMIER sommet. Le code d'origine voulait la plus
 * petite distance aux sommets, mais ne met jamais `d` à jour : le portage
 * garde ce comportement, dont dépendent les tirages (filtre des quartiers).
 */
export function distance(p: readonly Pt[], q: Pt): number {
  return Pt.distance(p[0]!, q);
}

export function smoothVertexEq(p: readonly Pt[], f = 1.0): Polygon {
  const len = p.length;
  let v1 = p[len - 1]!;
  let v2 = p[0]!;
  const out: Polygon = [];
  for (let i = 0; i < len; i++) {
    const v0 = v1;
    v1 = v2;
    v2 = p[(i + 1) % len]!;
    out.push(new Pt((v0.x + v1.x * f + v2.x) / (2 + f), (v0.y + v1.y * f + v2.y) / (2 + f)));
  }
  return out;
}

export function filterShort(p: readonly Pt[], threshold: number): Polygon {
  let i = 1;
  let v0 = p[0]!;
  let v1: Pt;
  const result: Polygon = [v0];
  do {
    do {
      v1 = p[i++]!;
    } while (Pt.distance(v0, v1) < threshold && i < p.length);
    result.push((v0 = v1));
  } while (i < p.length);
  return result;
}

/** Rentre une arête (désignée par son premier sommet) de `d`. Change les sommets, pas leur nombre. */
export function inset(p: Polygon, p1: Pt, d: number): void {
  const i1 = p.indexOf(p1);
  const i0 = i1 > 0 ? i1 - 1 : p.length - 1;
  const p0 = p[i0]!;
  const i2 = i1 < p.length - 1 ? i1 + 1 : 0;
  const p2 = p[i2]!;
  const i3 = i2 < p.length - 1 ? i2 + 1 : 0;
  const p3 = p[i3]!;

  const v0 = p1.subtract(p0);
  const v1 = p2.subtract(p1);
  const v2 = p3.subtract(p2);

  let cos = v0.dot(v1) / v0.length / v1.length;
  let z = v0.x * v1.y - v0.y * v1.x;
  let t = d / Math.sqrt(1 - cos * cos);
  t = z > 0 ? Math.min(t, v0.length * 0.99) : Math.min(t, v1.length * 0.5);
  t *= sign(z);
  p[i1] = p1.subtract(v0.norm(t));

  cos = v1.dot(v2) / v1.length / v2.length;
  z = v1.x * v2.y - v1.y * v2.x;
  t = d / Math.sqrt(1 - cos * cos);
  t = z > 0 ? Math.min(t, v2.length * 0.99) : Math.min(t, v1.length * 0.5);
  p[i2] = p2.add(v2.norm(t));
}

export function insetAll(p: readonly Pt[], d: readonly number[]): Polygon {
  const q = copy(p);
  for (let i = 0; i < q.length; i++) if (d[i] !== 0) inset(q, q[i]!, d[i]!);
  return q;
}

export function insetEq(p: Polygon, d: number): void {
  for (let i = 0; i < p.length; i++) inset(p, p[i]!, d);
}

/** Rentre chaque arête de sa distance ; fiable surtout à distances égales. Change le nombre de sommets. */
export function buffer(p: readonly Pt[], d: readonly number[]): Polygon {
  // Un polygone (peut-être invalide) aux arêtes décalées.
  const q: Polygon = [];
  let k = 0;
  forEdge(p, (v0, v1) => {
    const dd = d[k++]!;
    if (dd === 0) {
      q.push(v0);
      q.push(v1);
    } else {
      const n = v1.subtract(v0).rotate90().norm(dd);
      q.push(v0.add(n));
      q.push(v1.add(n));
    }
  });

  // Les auto-intersections : chaque point d'intersection s'ajoute deux fois, une par arête.
  let wasCut: boolean;
  let lastEdge = 0;
  do {
    wasCut = false;
    const n = q.length;
    for (let i = lastEdge; i < n - 2; i++) {
      lastEdge = i;
      const p11 = q[i]!;
      const p12 = q[i + 1]!;
      const x1 = p11.x;
      const y1 = p11.y;
      const dx1 = p12.x - x1;
      const dy1 = p12.y - y1;
      const end = i > 0 ? n : n - 1;
      for (let j = i + 2; j < end; j++) {
        const p21 = q[j]!;
        const p22 = j < n - 1 ? q[j + 1]! : q[0]!;
        const x2 = p21.x;
        const y2 = p21.y;
        const inter = intersectLines(x1, y1, dx1, dy1, x2, y2, p22.x - x2, p22.y - y2);
        if (inter !== null && inter.x > DELTA && inter.x < 1 - DELTA && inter.y > DELTA && inter.y < 1 - DELTA) {
          const pn = new Pt(x1 + dx1 * inter.x, y1 + dy1 * inter.x);
          q.splice(j + 1, 0, pn);
          q.splice(i + 1, 0, pn);
          wasCut = true;
          break;
        }
      }
      if (wasCut) break;
    }
  } while (wasCut);

  // La plus grande des parties.
  const regular: number[] = [];
  for (let i = 0; i < q.length; i++) regular.push(i);
  let bestPart: Polygon | null = null;
  let bestPartSq = Number.NEGATIVE_INFINITY;
  while (regular.length > 0) {
    const indices: number[] = [];
    const start = regular[0]!;
    let i = start;
    do {
      indices.push(i);
      remove(regular, i);
      const nx = (i + 1) % q.length;
      const v = q[nx]!;
      let next1 = q.indexOf(v);
      if (next1 === nx) next1 = q.lastIndexOf(v);
      i = next1 === -1 ? nx : next1;
    } while (i !== start);
    const part = indices.map((ix) => q[ix]!);
    const s = square(part);
    if (s > bestPartSq) {
      bestPart = part;
      bestPartSq = s;
    }
  }
  return bestPart ?? [];
}

export function bufferEq(p: readonly Pt[], d: number): Polygon {
  return buffer(
    p,
    p.map(() => d),
  );
}

/** Rentre chaque arête de sa distance en coupant ; ne peut pas élargir. Rend un polygone convexe. */
export function shrink(p: readonly Pt[], d: readonly number[]): Polygon {
  let q = copy(p);
  let k = 0;
  forEdge(p, (v1, v2) => {
    const dd = d[k++]!;
    if (dd > 0) {
      const n = v2.subtract(v1).rotate90().norm(dd);
      q = cut(q, v1.add(n), v2.add(n), 0)[0]!;
    }
  });
  return q;
}

export function shrinkEq(p: readonly Pt[], d: number): Polygon {
  return shrink(
    p,
    p.map(() => d),
  );
}

/** Coupe une pelure le long d'une arête. */
export function peel(p: readonly Pt[], v1: Pt, d: number): Polygon {
  const i1 = p.indexOf(v1);
  const i2 = i1 === p.length - 1 ? 0 : i1 + 1;
  const v2 = p[i2]!;
  const n = v2.subtract(v1).rotate90().norm(d);
  return cut(p, v1.add(n), v2.add(n), 0)[0]!;
}

/** Ne garde que `n` sommets, en retirant les plus plats. */
export function simplify(p: Polygon, n: number): void {
  let len = p.length;
  while (len > n) {
    let result = 0;
    let min = Number.POSITIVE_INFINITY;
    let b = p[len - 1]!;
    let c = p[0]!;
    for (let i = 0; i < len; i++) {
      const a = b;
      b = c;
      c = p[(i + 1) % len]!;
      const measure = Math.abs(a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y));
      if (measure < min) {
        result = i;
        min = measure;
      }
    }
    p.splice(result, 1);
    len--;
  }
}

export function findEdge(p: readonly Pt[], a: Pt, b: Pt): number {
  const index = p.indexOf(a);
  return index !== -1 && p[(index + 1) % p.length] === b ? index : -1;
}

export function borders(p: readonly Pt[], another: readonly Pt[]): boolean {
  const len1 = p.length;
  const len2 = another.length;
  for (let i = 0; i < len1; i++) {
    const j = another.indexOf(p[i]!);
    if (j !== -1) {
      const nx = p[(i + 1) % len1];
      if (nx === another[(j + 1) % len2] || nx === another[(j + len2 - 1) % len2]) return true;
    }
  }
  return false;
}

export function split(p: readonly Pt[], p1: Pt, p2: Pt): [Polygon, Polygon] {
  return spliti(p, p.indexOf(p1), p.indexOf(p2));
}

export function spliti(p: readonly Pt[], i1: number, i2: number): [Polygon, Polygon] {
  if (i1 > i2) [i1, i2] = [i2, i1];
  return [p.slice(i1, i2 + 1), p.slice(i2).concat(p.slice(0, i1 + 1))];
}

/** Coupe le polygone par la droite (p1, p2), avec une rue de largeur `gap` entre les deux moitiés. */
export function cut(p: readonly Pt[], p1: Pt, p2: Pt, gap = 0): Polygon[] {
  const x1 = p1.x;
  const y1 = p1.y;
  const dx1 = p2.x - x1;
  const dy1 = p2.y - y1;
  const len = p.length;
  let edge1 = 0;
  let ratio1 = 0;
  let edge2 = 0;
  let ratio2 = 0;
  let n = 0;
  for (let i = 0; i < len; i++) {
    const v0 = p[i]!;
    const v1 = p[(i + 1) % len]!;
    const t = intersectLines(x1, y1, dx1, dy1, v0.x, v0.y, v1.x - v0.x, v1.y - v0.y);
    if (t !== null && t.y >= 0 && t.y <= 1) {
      if (n === 0) {
        edge1 = i;
        ratio1 = t.x;
      } else if (n === 1) {
        edge2 = i;
        ratio2 = t.x;
      }
      n++;
    }
  }
  if (n !== 2) return [copy(p)];

  const point1 = p1.add(p2.subtract(p1).scale(ratio1));
  const point2 = p1.add(p2.subtract(p1).scale(ratio2));
  let half1: Polygon = p.slice(edge1 + 1, edge2 + 1);
  half1.unshift(point1);
  half1.push(point2);
  let half2: Polygon = p.slice(edge2 + 1).concat(p.slice(0, edge1 + 1));
  half2.unshift(point2);
  half2.push(point1);
  if (gap > 0) {
    half1 = peel(half1, point2, gap / 2);
    half2 = peel(half2, point1, gap / 2);
  }
  const v = vectori(p, edge1);
  return cross(dx1, dy1, v.x, v.y) > 0 ? [half1, half2] : [half2, half1];
}

/** Les poids d'un point par rapport aux sommets (inverse de la distance, normalisés). */
export function interpolateWeights(p: readonly Pt[], q: Pt): number[] {
  let sum = 0;
  const dd = p.map((v) => {
    const d = 1 / Pt.distance(v, q);
    sum += d;
    return d;
  });
  return dd.map((d) => d / sum);
}

export function rect(w = 1.0, h = 1.0): Polygon {
  return [new Pt(-w / 2, -h / 2), new Pt(w / 2, -h / 2), new Pt(w / 2, h / 2), new Pt(-w / 2, h / 2)];
}

export function regular(n = 8, r = 1.0): Polygon {
  const out: Polygon = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    out.push(new Pt(r * Math.cos(a), r * Math.sin(a)));
  }
  return out;
}

export function circle(r = 1.0): Polygon {
  return regular(16, r);
}
