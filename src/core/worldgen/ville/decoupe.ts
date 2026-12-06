// Porté de TownGeneratorOS de Watabou (https://github.com/watabou/TownGeneratorOS),
// sous licence GPL-3.0 : `towngenerator/building/Cutter.hx`. Voir NOTICE.md.
import { interpolate } from "./geomUtils";
import { Pt } from "./point";
import { centroid, cut, findEdge, forEdge, next, shrink, type Polygon } from "./polygon";
import { minBy } from "./tableaux";

/** Coupe un polygone en deux par une droite qui part d'un côté (`ratio` le long de `vertex → suivant`). */
export function bisect(poly: Polygon, vertex: Pt, ratio = 0.5, angle = 0.0, gap = 0.0): Polygon[] {
  const nxt = next(poly, vertex);
  const p1 = interpolate(vertex, nxt, ratio);
  const d = nxt.subtract(vertex);
  const cosB = Math.cos(angle);
  const sinB = Math.sin(angle);
  const vx = d.x * cosB - d.y * sinB;
  const vy = d.y * cosB + d.x * sinB;
  const p2 = new Pt(p1.x - vy, p1.y + vx);
  return cut(poly, p1, p2, gap);
}

/** Des secteurs du centre vers chaque côté (les allées d'un parc). */
export function radial(poly: Polygon, center: Pt | null = null, gap = 0.0): Polygon[] {
  const c = center ?? centroid(poly);
  const sectors: Polygon[] = [];
  forEdge(poly, (v0, v1) => {
    let sector: Polygon = [c, v0, v1];
    if (gap > 0) sector = shrink(sector, [gap / 2, 0, gap / 2]);
    sectors.push(sector);
  });
  return sectors;
}

/** Des secteurs depuis le sommet le plus proche du centre. */
export function semiRadial(poly: Polygon, center: Pt | null = null, gap = 0.0): Polygon[] {
  let c = center;
  if (c === null) {
    const g = centroid(poly);
    c = minBy(poly, (v) => Pt.distance(v, g));
  }
  const demi = gap / 2;
  const sectors: Polygon[] = [];
  forEdge(poly, (v0, v1) => {
    if (v0 !== c && v1 !== c) {
      let sector: Polygon = [c, v0, v1];
      if (demi > 0) {
        const d = [findEdge(poly, c, v0) === -1 ? demi : 0, 0, findEdge(poly, v1, c) === -1 ? demi : 0];
        sector = shrink(sector, d);
      }
      sectors.push(sector);
    }
  });
  return sectors;
}

/** Une couronne d'épaisseur donnée le long des côtés (un temple en anneau). */
export function ring(poly: Polygon, thickness: number): Polygon[] {
  const slices: { p1: Pt; p2: Pt; len: number }[] = [];
  forEdge(poly, (v1, v2) => {
    const v = v2.subtract(v1);
    const n = v.rotate90().norm(thickness);
    slices.push({ p1: v1.add(n), p2: v2.add(n), len: v.length });
  });
  // Les côtés courts d'abord.
  slices.sort((s1, s2) => s1.len - s2.len);
  const peel: Polygon[] = [];
  let p = poly;
  for (const s of slices) {
    const halves = cut(p, s.p1, s.p2);
    p = halves[0]!;
    if (halves.length === 2) peel.push(halves[1]!);
  }
  return peel;
}
