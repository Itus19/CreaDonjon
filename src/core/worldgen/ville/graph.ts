// Porté de TownGeneratorOS de Watabou (https://github.com/watabou/TownGeneratorOS),
// sous licence GPL-3.0 : `geom/Graph.hx`. Voir NOTICE.md.
import { remove } from "./tableaux";

export class GraphNode {
  readonly links = new Map<GraphNode, number>();

  link(node: GraphNode, price = 1, symmetrical = true): void {
    this.links.set(node, price);
    if (symmetrical) node.links.set(this, price);
  }

  unlink(node: GraphNode, symmetrical = true): void {
    this.links.delete(node);
    if (symmetrical) node.links.delete(this);
  }

  unlinkAll(): void {
    for (const node of [...this.links.keys()]) this.unlink(node);
  }
}

/**
 * Le graphe des rues. `aStar` est en fait un parcours au plus court sans
 * heuristique, et sa file n'est pas triée : le portage le garde tel quel,
 * les rues tirées en dépendent.
 */
export class Graph {
  readonly nodes: GraphNode[] = [];

  add(node: GraphNode = new GraphNode()): GraphNode {
    this.nodes.push(node);
    return node;
  }

  remove(node: GraphNode): void {
    node.unlinkAll();
    remove(this.nodes, node);
  }

  aStar(start: GraphNode, goal: GraphNode, exclude: readonly GraphNode[] | null = null): GraphNode[] | null {
    const closedSet: GraphNode[] = exclude ? exclude.slice() : [];
    const openSet: GraphNode[] = [start];
    const cameFrom = new Map<GraphNode, GraphNode>();
    const gScore = new Map<GraphNode, number>([[start, 0]]);

    while (openSet.length > 0) {
      const current = openSet.shift()!;
      if (current === goal) return this.buildPath(cameFrom, current);
      remove(openSet, current);
      closedSet.push(current);
      const curScore = gScore.get(current)!;
      for (const [neighbour, price] of current.links) {
        if (closedSet.includes(neighbour)) continue;
        const score = curScore + price;
        if (!openSet.includes(neighbour)) openSet.push(neighbour);
        else if (score >= gScore.get(neighbour)!) continue;
        cameFrom.set(neighbour, current);
        gScore.set(neighbour, score);
      }
    }
    return null;
  }

  private buildPath(cameFrom: Map<GraphNode, GraphNode>, current: GraphNode): GraphNode[] {
    const path = [current];
    let c = current;
    while (cameFrom.has(c)) {
      c = cameFrom.get(c)!;
      path.push(c);
    }
    return path;
  }
}
