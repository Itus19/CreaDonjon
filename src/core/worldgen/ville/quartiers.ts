// Porté de TownGeneratorOS de Watabou (https://github.com/watabou/TownGeneratorOS),
// sous licence GPL-3.0 : `towngenerator/wards/*.hx`. Voir NOTICE.md.
import { bisect, radial, ring, semiRadial } from "./decoupe";
import { distance2line, interpolate, scalar } from "./geomUtils";
import type { Model } from "./modele";
import { CurtainWall } from "./murailles";
import type { Patch } from "./patch";
import { Pt } from "./point";
import {
  borders,
  buffer,
  centroid,
  circle,
  compactness,
  center as centreDe,
  cut,
  distance,
  findEdge,
  forEdge,
  interpolateWeights,
  isConvex,
  next,
  offset,
  rect,
  rotate,
  shrink,
  shrinkEq,
  square,
  vector,
  type Polygon,
} from "./polygon";
import { maxBy, minBy } from "./tableaux";

/**
 * Le genre d'un quartier : identifiant technique. Les libellés français
 * viendront avec l'adaptateur (V3.2-130, partie 4).
 */
export type WardKind =
  | "countryside"
  | "farm"
  | "castle"
  | "temple"
  | "market"
  | "craftsmen"
  | "merchant"
  | "administration"
  | "patriciate"
  | "slum"
  | "military"
  | "park"
  | "gate"
  /** V5-13 : un village entier, sans quartiers. */
  | "village";

export const MAIN_STREET = 2.0;
export const REGULAR_STREET = 1.0;
export const ALLEY = 0.6;
/** V5-13 : un faubourg se tient au bord de sa route, moins serré qu'à la porte. */
const DENSITE_LE_LONG_D_UNE_ROUTE = 0.6;

/** Un quartier : la parcelle, et les bâtiments qu'on y découpe (`geometry`). */
export class Ward {
  readonly kind: WardKind = "countryside";
  geometry: Polygon[] = [];

  constructor(
    readonly model: Model,
    readonly patch: Patch,
  ) {}

  createGeometry(): void {
    this.geometry = [];
  }

  /** La parcelle moins la demi-largeur des rues qui la bordent. */
  getCityBlock(): Polygon {
    const model = this.model;
    const patch = this.patch;
    const insetDist: number[] = [];
    const innerPatch = model.wall === null || patch.withinWalls;
    forEdge(patch.shape, (v0, v1) => {
      if (model.wall !== null && model.wall.bordersBy(patch, v0, v1)) {
        // Pas trop près du mur.
        insetDist.push(MAIN_STREET / 2);
      } else {
        let onStreet = innerPatch && model.plaza !== null && findEdge(model.plaza.shape, v1, v0) !== -1;
        if (!onStreet) {
          for (const street of model.arteries) {
            if (street.includes(v0) && street.includes(v1)) {
              onStreet = true;
              break;
            }
          }
        }
        insetDist.push((onStreet ? MAIN_STREET : innerPatch ? REGULAR_STREET : ALLEY) / 2);
      }
    });
    return isConvex(patch.shape) ? shrink(patch.shape, insetDist) : buffer(patch.shape, insetDist);
  }

  /** Aux faubourgs, on clairsème les bâtiments loin des routes et de la ville. */
  protected filterOutskirts(): void {
    const model = this.model;
    const patch = this.patch;
    const alea = model.alea;
    const populatedEdges: { x: number; y: number; dx: number; dy: number; d: number }[] = [];

    const addEdge = (v1: Pt, v2: Pt, factor = 1.0): void => {
      const dx = v2.x - v1.x;
      const dy = v2.y - v1.y;
      const distances = new Map<Pt, number>();
      const d = maxBy(patch.shape, (v) => {
        const dist = (v !== v1 && v !== v2 ? distance2line(v1.x, v1.y, dx, dy, v.x, v.y) : 0) * factor;
        distances.set(v, dist);
        return dist;
      });
      populatedEdges.push({ x: v1.x, y: v1.y, dx, dy, d: distances.get(d)! });
    };

    forEdge(patch.shape, (v1, v2) => {
      let onRoad = false;
      for (const street of model.arteries) {
        if (street.includes(v1) && street.includes(v2)) {
          onRoad = true;
          break;
        }
      }
      if (onRoad) {
        addEdge(v1, v2, 1);
      } else {
        const n = model.getNeighbour(patch, v1);
        if (n !== null && n.withinCity) addEdge(v1, v2, model.isEnclosed(n) ? 1 : 0.4);
      }
    });

    // Par sommet : 1 à une porte, sinon (0 à 2) s'il n'appartient qu'à des parcelles de la ville, sinon 0.
    const density = patch.shape.map((v) =>
      model.gates.includes(v)
        ? 1
        : model.patchByVertex(v).every((p) => p.withinCity)
          ? 2 * alea.float()
          : model.voies !== null && model.arteries.some((a) => a.includes(v))
            ? DENSITE_LE_LONG_D_UNE_ROUTE
            : 0,
    );

    this.geometry = this.geometry.filter((building) => {
      let minDist = 1.0;
      for (const edge of populatedEdges) {
        for (const v of building) {
          const d = distance2line(edge.x, edge.y, edge.dx, edge.dy, v.x, v.y);
          const dist = d / edge.d;
          if (dist < minDist) minDist = dist;
        }
      }
      const c = centreDe(building);
      const w = interpolateWeights(patch.shape, c);
      let p = 0.0;
      for (let j = 0; j < w.length; j++) p += density[j]! * w[j]!;
      minDist /= p;
      return alea.fuzzy(1) > minDist;
    });
  }
}

/** Découpe un îlot en bâtiments par des allées successives sur le plus long côté. */
export function createAlleys(
  model: Model,
  p: Polygon,
  minSq: number,
  gridChaos: number,
  sizeChaos: number,
  emptyProb = 0.04,
  split = true,
): Polygon[] {
  const alea = model.alea;
  let v: Pt | null = null;
  let length = -1.0;
  forEdge(p, (p0, p1) => {
    const len = Pt.distance(p0, p1);
    if (len > length) {
      length = len;
      v = p0;
    }
  });

  const spread = 0.8 * gridChaos;
  const ratio = (1 - spread) / 2 + alea.float() * spread;
  // Des bâtiments aussi rectangulaires que possible, même dans un quartier chaotique.
  const angleSpread = (Math.PI / 6) * gridChaos * (square(p) < minSq * 4 ? 0.0 : 1);
  const b = (alea.float() - 0.5) * angleSpread;
  const halves = bisect(p, v!, ratio, b, split ? ALLEY : 0.0);

  let buildings: Polygon[] = [];
  for (const half of halves) {
    if (square(half) < minSq * Math.pow(2, 4 * sizeChaos * (alea.float() - 0.5))) {
      if (!alea.bool(emptyProb)) buildings.push(half);
    } else {
      buildings = buildings.concat(
        createAlleys(model, half, minSq, gridChaos, sizeChaos, emptyProb, square(half) > minSq / (alea.float() * alea.float())),
      );
    }
  }
  return buildings;
}

function findLongestEdge(poly: Polygon): Pt {
  return minBy(poly, (v) => -vector(poly, v).length);
}

/** Découpe un bloc en bâtiments à angles droits (château, temple, ferme). */
export function createOrthoBuilding(model: Model, poly: Polygon, minBlockSq: number, fill: number): Polygon[] {
  const alea = model.alea;
  const slice = (pl: Polygon, c1: Pt, c2: Pt): Polygon[] => {
    const v0 = findLongestEdge(pl);
    const v1 = next(pl, v0);
    const v = v1.subtract(v0);
    const ratio = 0.4 + alea.float() * 0.2;
    const p1 = interpolate(v0, v1, ratio);
    const c = Math.abs(scalar(v.x, v.y, c1.x, c1.y)) < Math.abs(scalar(v.x, v.y, c2.x, c2.y)) ? c1 : c2;
    const halves = cut(pl, p1, p1.add(c));
    let buildings: Polygon[] = [];
    for (const half of halves) {
      if (square(half) < minBlockSq * Math.pow(2, alea.normal() * 2 - 1)) {
        if (alea.bool(fill)) buildings.push(half);
      } else {
        buildings = buildings.concat(slice(half, c1, c2));
      }
    }
    return buildings;
  };

  if (square(poly) < minBlockSq) return [poly];
  const c1 = vector(poly, findLongestEdge(poly));
  const c2 = c1.rotate90();
  // L'original boucle sans fin tant que rien ne reste ; on borne, sans changer les tirages réussis.
  for (let essai = 0; essai < 100; essai++) {
    const blocks = slice(poly, c1, c2);
    if (blocks.length > 0) return blocks;
  }
  return [poly];
}

/** Les quartiers d'habitation : allées et bâtiments, clairsemés aux faubourgs. */
abstract class CommonWard extends Ward {
  constructor(
    model: Model,
    patch: Patch,
    private readonly minSq: number,
    private readonly gridChaos: number,
    private readonly sizeChaos: number,
    private readonly emptyProb = 0.04,
  ) {
    super(model, patch);
  }

  override createGeometry(): void {
    const block = this.getCityBlock();
    this.geometry = createAlleys(this.model, block, this.minSq, this.gridChaos, this.sizeChaos, this.emptyProb);
    if (!this.model.isEnclosed(this.patch)) this.filterOutskirts();
  }
}

export class CraftsmenWard extends CommonWard {
  override readonly kind = "craftsmen";
  constructor(model: Model, patch: Patch) {
    const a = model.alea;
    // De petits à grands bâtiments, plutôt réguliers.
    super(model, patch, 10 + 80 * a.float() * a.float(), 0.5 + a.float() * 0.2, 0.6);
  }
}

export class MerchantWard extends CommonWard {
  override readonly kind = "merchant";
  constructor(model: Model, patch: Patch) {
    const a = model.alea;
    super(model, patch, 50 + 60 * a.float() * a.float(), 0.5 + a.float() * 0.3, 0.7, 0.15);
  }
  /** Le plus près possible du centre. */
  static rateLocation(model: Model, patch: Patch): number {
    return distance(patch.shape, model.plaza !== null ? centreDe(model.plaza.shape) : model.center);
  }
}

export class AdministrationWard extends CommonWard {
  override readonly kind = "administration";
  constructor(model: Model, patch: Patch) {
    const a = model.alea;
    super(model, patch, 80 + 30 * a.float() * a.float(), 0.1 + a.float() * 0.3, 0.3);
  }
  /** Sur la place si possible, sinon au plus près. */
  static rateLocation(model: Model, patch: Patch): number {
    return model.plaza !== null
      ? borders(patch.shape, model.plaza.shape)
        ? 0
        : distance(patch.shape, centreDe(model.plaza.shape))
      : distance(patch.shape, model.center);
  }
}

export class PatriciateWard extends CommonWard {
  override readonly kind = "patriciate";
  constructor(model: Model, patch: Patch) {
    const a = model.alea;
    super(model, patch, 80 + 30 * a.float() * a.float(), 0.5 + a.float() * 0.3, 0.8, 0.2);
  }
  /** Près d'un parc, loin des taudis. */
  static rateLocation(model: Model, patch: Patch): number {
    let rate = 0;
    for (const p of model.patches) {
      if (p.ward !== null && borders(p.shape, patch.shape)) {
        if (p.ward instanceof Park) rate--;
        else if (p.ward instanceof Slum) rate++;
      }
    }
    return rate;
  }
}

export class Slum extends CommonWard {
  override readonly kind = "slum";
  constructor(model: Model, patch: Patch) {
    const a = model.alea;
    super(model, patch, 10 + 30 * a.float() * a.float(), 0.6 + a.float() * 0.4, 0.8, 0.03);
  }
  /** Le plus loin possible du centre. */
  static rateLocation(model: Model, patch: Patch): number {
    return -distance(patch.shape, model.plaza !== null ? centreDe(model.plaza.shape) : model.center);
  }
}

export class GateWard extends CommonWard {
  override readonly kind = "gate";
  constructor(model: Model, patch: Patch) {
    const a = model.alea;
    super(model, patch, 10 + 50 * a.float() * a.float(), 0.5 + a.float() * 0.3, 0.7);
  }
}

export class MilitaryWard extends Ward {
  override readonly kind = "military";
  override createGeometry(): void {
    const a = this.model.alea;
    const block = this.getCityBlock();
    this.geometry = createAlleys(this.model, block, Math.sqrt(square(block)) * (1 + a.float()), 0.1 + a.float() * 0.3, 0.3, 0.25);
  }
  /** Contre la citadelle ou la muraille. */
  static rateLocation(model: Model, patch: Patch): number {
    if (model.citadel !== null && borders(model.citadel.shape, patch.shape)) return 0;
    if (model.wall !== null && model.wall.borders(patch)) return 1;
    return model.citadel === null && model.wall === null ? 0 : Number.POSITIVE_INFINITY;
  }
}

export class Park extends Ward {
  override readonly kind = "park";
  override createGeometry(): void {
    const block = this.getCityBlock();
    this.geometry = compactness(block) >= 0.7 ? radial(block, null, ALLEY) : semiRadial(block, null, ALLEY);
  }
}

export class Cathedral extends Ward {
  override readonly kind = "temple";
  override createGeometry(): void {
    const a = this.model.alea;
    this.geometry = a.bool(0.4)
      ? ring(this.getCityBlock(), 2 + a.float() * 4)
      : createOrthoBuilding(this.model, this.getCityBlock(), 50, 0.8);
  }
  /** Sur la place si possible, sinon au plus près. */
  static rateLocation(model: Model, patch: Patch): number {
    if (model.plaza !== null && borders(patch.shape, model.plaza.shape)) return -1 / square(patch.shape);
    return distance(patch.shape, model.plaza !== null ? centreDe(model.plaza.shape) : model.center) * square(patch.shape);
  }
}

export class Market extends Ward {
  override readonly kind = "market";
  override createGeometry(): void {
    const a = this.model.alea;
    const shape = this.patch.shape;
    // Une statue ou une fontaine ; la statue est toujours décentrée, la fontaine parfois.
    const statue = a.bool(0.6);
    const decale = statue || a.bool(0.3);
    let v0: Pt | null = null;
    let v1: Pt | null = null;
    if (statue || decale) {
      let length = -1.0;
      forEdge(shape, (p0, p1) => {
        const len = Pt.distance(p0, p1);
        if (len > length) {
          length = len;
          v0 = p0;
          v1 = p1;
        }
      });
    }
    let object: Polygon;
    if (statue) {
      object = rect(1 + a.float(), 1 + a.float());
      rotate(object, Math.atan2(v1!.y - v0!.y, v1!.x - v0!.x));
    } else {
      object = circle(1 + a.float());
    }
    if (decale) {
      const gravity = interpolate(v0!, v1!);
      offset(object, interpolate(centroid(shape), gravity, 0.2 + a.float() * 0.4));
    } else {
      offset(object, centroid(shape));
    }
    this.geometry = [object];
  }
  /** Deux marchés ne se touchent pas ; pas beaucoup plus grand que la place. */
  static rateLocation(model: Model, patch: Patch): number {
    for (const p of model.inner) {
      if (p.ward instanceof Market && borders(p.shape, patch.shape)) return Number.POSITIVE_INFINITY;
    }
    return model.plaza !== null ? square(patch.shape) / square(model.plaza.shape) : distance(patch.shape, model.center);
  }
}

export class Farm extends Ward {
  override readonly kind = "farm";
  override createGeometry(): void {
    const a = this.model.alea;
    const housing = rect(4, 4);
    const pos = interpolate(a.pick(this.patch.shape), centroid(this.patch.shape), 0.3 + a.float() * 0.4);
    rotate(housing, a.float() * Math.PI);
    offset(housing, pos);
    this.geometry = createOrthoBuilding(this.model, housing, 8, 0.5);
  }
}

export class Castle extends Ward {
  override readonly kind = "castle";
  readonly wall: CurtainWall;
  constructor(model: Model, patch: Patch) {
    super(model, patch);
    this.wall = new CurtainWall(
      true,
      model,
      [patch],
      patch.shape.filter((v) => model.patchByVertex(v).some((p) => !p.withinCity)),
    );
  }
  override createGeometry(): void {
    const block = shrinkEq(this.patch.shape, MAIN_STREET * 2);
    this.geometry = createOrthoBuilding(this.model, block, Math.sqrt(square(block)) * 4, 0.6);
  }
}

/** Un genre de quartier à placer : comment le bâtir, et où il se plaît (plus bas = mieux ; sans note, au hasard). */
export interface TypeDeQuartier {
  readonly creer: (model: Model, patch: Patch) => Ward;
  readonly noter?: (model: Model, patch: Patch) => number;
}

const ARTISANS: TypeDeQuartier = { creer: (m, p) => new CraftsmenWard(m, p) };
const MARCHANDS: TypeDeQuartier = { creer: (m, p) => new MerchantWard(m, p), noter: MerchantWard.rateLocation };
const TEMPLE: TypeDeQuartier = { creer: (m, p) => new Cathedral(m, p), noter: Cathedral.rateLocation };
const ADMINISTRATION: TypeDeQuartier = {
  creer: (m, p) => new AdministrationWard(m, p),
  noter: AdministrationWard.rateLocation,
};
export const TAUDIS: TypeDeQuartier = { creer: (m, p) => new Slum(m, p), noter: Slum.rateLocation };
const PATRICIAT: TypeDeQuartier = { creer: (m, p) => new PatriciateWard(m, p), noter: PatriciateWard.rateLocation };
const MARCHE: TypeDeQuartier = { creer: (m, p) => new Market(m, p), noter: Market.rateLocation };
const MILITAIRE: TypeDeQuartier = { creer: (m, p) => new MilitaryWard(m, p), noter: MilitaryWard.rateLocation };
const PARC: TypeDeQuartier = { creer: (m, p) => new Park(m, p) };

/** V5-13 : comment bâtir et placer chaque genre, pour une ville dont la société choisit les quartiers. */
export const TYPES: Partial<Record<WardKind, TypeDeQuartier>> = {
  craftsmen: ARTISANS,
  merchant: MARCHANDS,
  temple: TEMPLE,
  administration: ADMINISTRATION,
  slum: TAUDIS,
  patriciate: PATRICIAT,
  market: MARCHE,
  military: MILITAIRE,
  park: PARC,
  gate: { creer: (m, p) => new GateWard(m, p) },
};

/** L'ordre dans lequel l'original place les quartiers intérieurs (`Model.WARDS`). */
export const WARDS: readonly TypeDeQuartier[] = [
  ARTISANS, ARTISANS, MARCHANDS, ARTISANS, ARTISANS, TEMPLE,
  ARTISANS, ARTISANS, ARTISANS, ARTISANS, ARTISANS,
  ARTISANS, ARTISANS, ARTISANS, ADMINISTRATION, ARTISANS,
  TAUDIS, ARTISANS, TAUDIS, PATRICIAT, MARCHE,
  TAUDIS, ARTISANS, ARTISANS, ARTISANS, TAUDIS,
  ARTISANS, ARTISANS, ARTISANS, MILITAIRE, TAUDIS,
  ARTISANS, PARC, PATRICIAT, MARCHE, MARCHANDS,
];
