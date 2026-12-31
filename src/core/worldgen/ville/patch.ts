// Porté de TownGeneratorOS de Watabou (https://github.com/watabou/TownGeneratorOS),
// sous licence GPL-3.0 : `towngenerator/building/Patch.hx`. Voir NOTICE.md.
import type { Pt } from "./point";
import type { Polygon } from "./polygon";
import type { MarquesDuQuartier } from "./programme";
import type { Ward } from "./quartiers";
import type { Region } from "./voronoi";

/** Une parcelle de la ville : une cellule du Voronoi, puis le quartier qu'on y bâtit. */
export class Patch {
  readonly shape: Polygon;
  ward: Ward | null = null;
  withinWalls = false;
  withinCity = false;
  /** V5-13 : ce qui distingue ce quartier (un métier, un peuple, une foi, une friche). */
  marques: MarquesDuQuartier = {};

  constructor(vertices: Pt[]) {
    this.shape = vertices;
  }

  static fromRegion(r: Region): Patch {
    return new Patch(r.vertices.map((tr) => tr.c));
  }
}
