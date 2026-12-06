// Porté de TownGeneratorOS de Watabou (https://github.com/watabou/TownGeneratorOS),
// sous licence GPL-3.0 : `towngenerator/building/Topology.hx`. Voir NOTICE.md.
import { Graph, type GraphNode } from "./graph";
import type { Model } from "./modele";
import { Pt } from "./point";
import { contains } from "./polygon";
import { addUnique, difference, last } from "./tableaux";

/** Le graphe des sommets de parcelles, où l'on trace rues et routes (murs fermés sauf aux portes). */
export class Topology {
  private readonly graph = new Graph();
  readonly pt2node = new Map<Pt, GraphNode>();
  readonly node2pt = new Map<GraphNode, Pt>();
  private readonly blocked: Pt[];
  readonly inner: GraphNode[] = [];
  readonly outer: GraphNode[] = [];

  constructor(model: Model) {
    let blocked: Pt[] = [];
    if (model.citadel !== null) blocked = blocked.concat(model.citadel.shape);
    if (model.wall !== null) blocked = blocked.concat(model.wall.shape);
    this.blocked = difference(blocked, model.gates);

    const border = model.border!.shape;
    for (const p of model.patches) {
      const withinCity = p.withinCity;
      let v1 = last(p.shape);
      let n1 = this.processPoint(v1);
      for (let i = 0; i < p.shape.length; i++) {
        const v0 = v1;
        v1 = p.shape[i]!;
        const n0 = n1;
        n1 = this.processPoint(v1);
        if (n0 !== null && !contains(border, v0)) addUnique(withinCity ? this.inner : this.outer, n0);
        if (n1 !== null && !contains(border, v1)) addUnique(withinCity ? this.inner : this.outer, n1);
        if (n0 !== null && n1 !== null) n0.link(n1, Pt.distance(v0, v1));
      }
    }
  }

  private processPoint(v: Pt): GraphNode | null {
    let n = this.pt2node.get(v);
    if (n === undefined) {
      n = this.graph.add();
      this.pt2node.set(v, n);
      this.node2pt.set(n, v);
    }
    return this.blocked.includes(v) ? null : n;
  }

  buildPath(from: Pt, to: Pt, exclude: readonly GraphNode[] | null = null): Pt[] | null {
    const a = this.pt2node.get(from);
    const b = this.pt2node.get(to);
    if (a === undefined || b === undefined) return null;
    const path = this.graph.aStar(a, b, exclude);
    return path === null ? null : path.map((n) => this.node2pt.get(n)!);
  }
}
