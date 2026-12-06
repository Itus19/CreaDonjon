// Porté de TownGeneratorOS de Watabou (https://github.com/watabou/TownGeneratorOS),
// sous licence GPL-3.0 : `geom/Voronoi.hx`. Voir NOTICE.md.
import { Pt } from "./point";
import { remove, sign } from "./tableaux";

/** Un triangle de Delaunay, sommets dans le sens direct, avec son cercle circonscrit. */
export class Triangle {
  readonly p1: Pt;
  readonly p2: Pt;
  readonly p3: Pt;
  readonly c: Pt;
  readonly r: number;

  constructor(p1: Pt, p2: Pt, p3: Pt) {
    const s = (p2.x - p1.x) * (p2.y + p1.y) + (p3.x - p2.x) * (p3.y + p2.y) + (p1.x - p3.x) * (p1.y + p3.y);
    this.p1 = p1;
    this.p2 = s > 0 ? p2 : p3;
    this.p3 = s > 0 ? p3 : p2;

    // Le cercle se calcule sur les sommets DANS L'ORDRE REÇU, comme l'original :
    // l'ordre réordonné peut aligner deux sommets sur un axe (tangente infinie).
    const x1 = (p1.x + p2.x) / 2;
    const y1 = (p1.y + p2.y) / 2;
    const x2 = (p2.x + p3.x) / 2;
    const y2 = (p2.y + p3.y) / 2;
    const dx1 = p1.y - p2.y;
    const dy1 = p2.x - p1.x;
    const dx2 = p2.y - p3.y;
    const dy2 = p3.x - p2.x;
    const tg1 = dy1 / dx1;
    const t2 = (y1 - y2 - (x1 - x2) * tg1) / (dy2 - dx2 * tg1);
    this.c = new Pt(x2 + dx2 * t2, y2 + dy2 * t2);
    this.r = Pt.distance(this.c, p1);
  }

  hasEdge(a: Pt, b: Pt): boolean {
    return (this.p1 === a && this.p2 === b) || (this.p2 === a && this.p3 === b) || (this.p3 === a && this.p1 === b);
  }
}

/** La cellule d'un germe : les triangles qui le touchent, triés par angle (leurs centres en sont les sommets). */
export class Region {
  readonly vertices: Triangle[] = [];
  constructor(readonly seed: Pt) {}

  sortVertices(): Region {
    this.vertices.sort((v1, v2) => this.compareAngles(v1, v2));
    return this;
  }

  center(): Pt {
    const c = new Pt();
    for (const v of this.vertices) c.addEq(v.c);
    c.scaleEq(1 / this.vertices.length);
    return c;
  }

  borders(r: Region): boolean {
    const len1 = this.vertices.length;
    const len2 = r.vertices.length;
    for (let i = 0; i < len1; i++) {
      const j = r.vertices.indexOf(this.vertices[i]!);
      if (j !== -1) return this.vertices[(i + 1) % len1] === r.vertices[(j + len2 - 1) % len2];
    }
    return false;
  }

  private compareAngles(v1: Triangle, v2: Triangle): number {
    const x1 = v1.c.x - this.seed.x;
    const y1 = v1.c.y - this.seed.y;
    const x2 = v2.c.x - this.seed.x;
    const y2 = v2.c.y - this.seed.y;
    if (x1 >= 0 && x2 < 0) return 1;
    if (x2 >= 0 && x1 < 0) return -1;
    if (x1 === 0 && x2 === 0) return y2 > y1 ? 1 : -1;
    return sign(x2 * y1 - x1 * y2);
  }
}

/**
 * Le diagramme de Voronoï, construit point par point (Bowyer et Watson) dans
 * un cadre de quatre points. Les cellules qui touchent le cadre ne sont pas
 * « réelles » (`partioning` les écarte).
 */
export class Voronoi {
  triangles: Triangle[] = [];
  readonly points: Pt[];
  readonly frame: Pt[];
  private regionsCache: Map<Pt, Region>;
  private regionsDirty: boolean;

  constructor(minx: number, miny: number, maxx: number, maxy: number) {
    const c1 = new Pt(minx, miny);
    const c2 = new Pt(minx, maxy);
    const c3 = new Pt(maxx, miny);
    const c4 = new Pt(maxx, maxy);
    this.frame = [c1, c2, c3, c4];
    this.points = [c1, c2, c3, c4];
    this.triangles.push(new Triangle(c1, c2, c3));
    this.triangles.push(new Triangle(c2, c3, c4));
    this.regionsCache = new Map(this.points.map((p) => [p, this.buildRegion(p)]));
    this.regionsDirty = false;
  }

  addPoint(p: Pt): void {
    const toSplit = this.triangles.filter((tr) => Pt.distance(p, tr.c) < tr.r);
    if (toSplit.length === 0) return;
    this.points.push(p);
    const a: Pt[] = [];
    const b: Pt[] = [];
    for (const t1 of toSplit) {
      let e1 = true;
      let e2 = true;
      let e3 = true;
      for (const t2 of toSplit) {
        if (t2 === t1) continue;
        // Deux triangles voisins ont leur arête commune en sens opposés.
        if (e1 && t2.hasEdge(t1.p2, t1.p1)) e1 = false;
        if (e2 && t2.hasEdge(t1.p3, t1.p2)) e2 = false;
        if (e3 && t2.hasEdge(t1.p1, t1.p3)) e3 = false;
        if (!(e1 || e2 || e3)) break;
      }
      if (e1) {
        a.push(t1.p1);
        b.push(t1.p2);
      }
      if (e2) {
        a.push(t1.p2);
        b.push(t1.p3);
      }
      if (e3) {
        a.push(t1.p3);
        b.push(t1.p1);
      }
    }
    let index = 0;
    do {
      this.triangles.push(new Triangle(p, a[index]!, b[index]!));
      index = a.indexOf(b[index]!);
    } while (index !== 0);
    for (const tr of toSplit) remove(this.triangles, tr);
    this.regionsDirty = true;
  }

  private buildRegion(p: Pt): Region {
    const r = new Region(p);
    for (const tr of this.triangles) if (tr.p1 === p || tr.p2 === p || tr.p3 === p) r.vertices.push(tr);
    return r.sortVertices();
  }

  get regions(): Map<Pt, Region> {
    if (this.regionsDirty) {
      this.regionsCache = new Map();
      this.regionsDirty = false;
      for (const p of this.points) this.regionsCache.set(p, this.buildRegion(p));
    }
    return this.regionsCache;
  }

  private isReal(tr: Triangle): boolean {
    return !(this.frame.includes(tr.p1) || this.frame.includes(tr.p2) || this.frame.includes(tr.p3));
  }

  triangulation(): Triangle[] {
    return this.triangles.filter((t) => this.isReal(t));
  }

  /** Les cellules réelles, dans l'ordre des points (le générateur s'en sert). */
  partioning(): Region[] {
    const result: Region[] = [];
    const regions = this.regions;
    for (const p of this.points) {
      const r = regions.get(p)!;
      if (r.vertices.every((v) => this.isReal(v))) result.push(r);
    }
    return result;
  }

  getNeighbours(r1: Region): Region[] {
    return [...this.regions.values()].filter((r2) => r1.borders(r2));
  }

  static relax(voronoi: Voronoi, toRelax: readonly Pt[] | null = null): Voronoi {
    const regions = voronoi.partioning();
    const points = voronoi.points.slice();
    for (const p of voronoi.frame) remove(points, p);
    const relaxed = toRelax ?? voronoi.points;
    for (const r of regions) {
      if (relaxed.includes(r.seed)) {
        remove(points, r.seed);
        points.push(r.center());
      }
    }
    return Voronoi.build(points);
  }

  static build(vertices: readonly Pt[]): Voronoi {
    let minx = 1e10;
    let miny = 1e10;
    let maxx = -1e9;
    let maxy = -1e9;
    for (const v of vertices) {
      if (v.x < minx) minx = v.x;
      if (v.y < miny) miny = v.y;
      if (v.x > maxx) maxx = v.x;
      if (v.y > maxy) maxy = v.y;
    }
    const dx = (maxx - minx) * 0.5;
    const dy = (maxy - miny) * 0.5;
    const voronoi = new Voronoi(minx - dx / 2, miny - dy / 2, maxx + dx / 2, maxy + dy / 2);
    for (const v of vertices) voronoi.addPoint(v);
    return voronoi;
  }
}
