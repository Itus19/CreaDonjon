// Porté de TownGeneratorOS de Watabou (https://github.com/watabou/TownGeneratorOS),
// sous licence GPL-3.0 : `towngenerator/building/Model.hx`. Voir NOTICE.md.
import { Alea } from "./alea";
import { CurtainWall, VilleRatee } from "./murailles";
import { Patch } from "./patch";
import { Pt } from "./point";
import { borders, centroid, compactness, contains, distance, findEdge, next, smoothVertexEq, type Polygon } from "./polygon";
import { Castle, Cathedral, CraftsmenWard, Farm, GateWard, Market, Slum, TAUDIS, Ward, WARDS } from "./quartiers";
import { last, minBy, remove, sign } from "./tableaux";
import { Topology } from "./topologie";
import { Voronoi } from "./voronoi";

export type Street = Polygon;

/** Ce que l'on peut imposer à la ville ; ce qui manque est tiré au sort, comme dans l'original. */
export interface OptionsDeVille {
  /** Parcelles intérieures : 6 bourg, 10 grand bourg, 15 petite ville, 24 grande ville, 40 métropole. */
  readonly nPatches: number;
  readonly seed: number;
  readonly plaza?: boolean;
  readonly citadel?: boolean;
  readonly walls?: boolean;
  /**
   * Ajouts de CreaDonjon (V3.2-130), absents de l'original : `true` garantit un
   * temple, `false` l'ôte ; `shanty` fait des faubourgs aux portes des taudis ;
   * `coastAngle` (radians) met la mer de ce côté, juste au-delà de la ville.
   */
  readonly temple?: boolean;
  readonly shanty?: boolean;
  readonly coastAngle?: number;
}

/** Au-delà, on renonce plutôt que de boucler sans fin (l'original réessaie indéfiniment). */
const ESSAIS_MAX = 50;

/**
 * La ville de TownGeneratorOS. Unité : à peu près un mètre. L'aléa est
 * propre à chaque modèle (l'original le partage), donc deux villes de même
 * graine et mêmes options sont identiques.
 */
export class Model {
  readonly alea: Alea;
  private readonly nPatches: number;
  private readonly plazaNeeded: boolean;
  private readonly citadelNeeded: boolean;
  private readonly wallsNeeded: boolean;
  private readonly temple: boolean | undefined;
  private readonly shanty: boolean;
  private readonly coastAngle: number | undefined;

  topology: Topology | null = null;
  patches: Patch[] = [];
  /** Les parcelles sous la mer (V3.2-130), hors de `patches`. */
  waterbody: Patch[] = [];
  /** Les parcelles dans les murs (ou toutes celles de la ville si elle est ouverte). */
  inner: Patch[] = [];
  citadel: Patch | null = null;
  plaza: Patch | null = null;
  center: Pt = new Pt(0, 0);
  border: CurtainWall | null = null;
  wall: CurtainWall | null = null;
  cityRadius = 0;
  /** Toutes les entrées, portes du château comprises. */
  gates: Pt[] = [];
  /** Rues (dans les murs) et routes (dehors) réunies, sans segment en double. */
  arteries: Street[] = [];
  streets: Street[] = [];
  roads: Street[] = [];
  /** Le nombre de tirages ratés avant celui-ci. */
  essaisRates = 0;

  constructor(options: OptionsDeVille) {
    this.alea = new Alea(options.seed);
    this.nPatches = options.nPatches;
    // L'original tire les trois, toujours : on garde les tirages même imposés, pour la même suite.
    const plaza = this.alea.bool();
    const citadel = this.alea.bool();
    const walls = this.alea.bool();
    this.plazaNeeded = options.plaza ?? plaza;
    this.citadelNeeded = options.citadel ?? citadel;
    this.wallsNeeded = options.walls ?? walls;
    this.temple = options.temple;
    this.shanty = options.shanty ?? false;
    this.coastAngle = options.coastAngle;

    for (;;) {
      try {
        this.build();
        return;
      } catch (e) {
        // Seul un tirage raté se recommence ; toute autre erreur est un bogue et remonte.
        if (!(e instanceof VilleRatee)) throw e;
        this.essaisRates++;
        if (this.essaisRates >= ESSAIS_MAX) throw new Error(`Ville impossible après ${ESSAIS_MAX} tirages : ${e.message}`);
      }
    }
  }

  private build(): void {
    this.streets = [];
    this.roads = [];
    this.citadel = null;
    this.plaza = null;
    this.wall = null;
    this.border = null;
    this.waterbody = [];
    this.buildPatches();
    this.optimizeJunctions();
    this.buildWalls();
    this.buildStreets();
    this.createWards();
    this.buildGeometry();
  }

  private buildPatches(): void {
    const alea = this.alea;
    const sa = alea.float() * 2 * Math.PI;
    const points: Pt[] = [];
    for (let i = 0; i < this.nPatches * 8; i++) {
      const a = sa + Math.sqrt(i) * 5;
      const r = i === 0 ? 0 : 10 + i * (2 + alea.float());
      points.push(new Pt(Math.cos(a) * r, Math.sin(a) * r));
    }
    let voronoi = Voronoi.build(points);

    // On détend les parcelles centrales.
    for (let i = 0; i < 3; i++) {
      const toRelax = [voronoi.points[0]!, voronoi.points[1]!, voronoi.points[2]!, voronoi.points[this.nPatches]!];
      voronoi = Voronoi.relax(voronoi, toRelax);
    }

    voronoi.points.sort((p1, p2) => sign(p1.length - p2.length));
    const regions = voronoi.partioning();

    this.patches = [];
    this.inner = [];
    let n = 0;
    for (const r of regions) {
      const patch = Patch.fromRegion(r);
      this.patches.push(patch);
      if (n === 0) {
        this.center = minBy(patch.shape, (p) => p.length);
        if (this.plazaNeeded) this.plaza = patch;
      } else if (n === this.nPatches && this.citadelNeeded) {
        this.citadel = patch;
        patch.withinCity = true;
      }
      if (n < this.nPatches) {
        patch.withinCity = true;
        patch.withinWalls = this.wallsNeeded;
        this.inner.push(patch);
      }
      n++;
    }
    if (this.coastAngle !== undefined) this.flood(this.coastAngle);
  }

  /**
   * La mer (V3.2-130) : les parcelles hors de la ville dont le centre passe,
   * dans la direction de la côte, le centre le plus avancé d'un quartier. Elles
   * quittent `patches` : ni mur, ni route, ni quartier n'y vont.
   */
  private flood(angle: number): void {
    const dir = new Pt(Math.cos(angle), Math.sin(angle));
    const ville = this.citadel === null ? this.inner : this.inner.concat([this.citadel]);
    let limite = Number.NEGATIVE_INFINITY;
    for (const p of ville) limite = Math.max(limite, centroid(p.shape).dot(dir));
    this.waterbody = this.patches.filter((p) => !p.withinCity && centroid(p.shape).dot(dir) > limite);
    this.patches = this.patches.filter((p) => !this.waterbody.includes(p));
  }

  private buildWalls(): void {
    const reserved = this.citadel !== null ? this.citadel.shape.slice() : [];
    const border = new CurtainWall(this.wallsNeeded, this, this.inner, reserved);
    this.border = border;
    if (this.wallsNeeded) {
      this.wall = border;
      border.buildTowers();
    }

    const radius = border.getRadius();
    this.patches = this.patches.filter((p) => distance(p.shape, this.center) < radius * 3);
    this.waterbody = this.waterbody.filter((p) => distance(p.shape, this.center) < radius * 3);
    this.gates = border.gates;

    if (this.citadel !== null) {
      const castle = new Castle(this, this.citadel);
      castle.wall.buildTowers();
      this.citadel.ward = castle;
      if (compactness(this.citadel.shape) < 0.75) throw new VilleRatee("Bad citadel shape!");
      this.gates = this.gates.concat(castle.wall.gates);
    }
  }

  patchByVertex(v: Pt): Patch[] {
    return this.patches.filter((patch) => contains(patch.shape, v));
  }

  private buildStreets(): void {
    const smoothStreet = (street: Street): void => {
      const smoothed = smoothVertexEq(street, 3);
      for (let i = 1; i < street.length - 1; i++) street[i]!.set(smoothed[i]!);
    };

    const topology = new Topology(this);
    this.topology = topology;

    for (const gate of this.gates) {
      // Chaque porte rejoint le coin le plus proche de la place, ou le carrefour central.
      const end = this.plaza !== null ? minBy(this.plaza.shape, (v) => Pt.distance(v, gate)) : this.center;
      const street = topology.buildPath(gate, end, topology.outer);
      if (street === null) throw new VilleRatee("Unable to build a street!");
      this.streets.push(street);

      if (this.border!.gates.includes(gate)) {
        const dir = gate.norm(1000);
        let start: Pt | null = null;
        let dist = Number.POSITIVE_INFINITY;
        for (const p of topology.node2pt.values()) {
          const d = Pt.distance(p, dir);
          if (d < dist) {
            dist = d;
            start = p;
          }
        }
        const road = start === null ? null : topology.buildPath(start, gate, topology.inner);
        if (road !== null) this.roads.push(road);
      }
    }

    this.tidyUpRoads();
    for (const a of this.arteries) smoothStreet(a);
  }

  private tidyUpRoads(): void {
    const segments: { start: Pt; end: Pt }[] = [];
    const cut2segments = (street: Street): void => {
      let v1 = street[0]!;
      for (let i = 1; i < street.length; i++) {
        const v0 = v1;
        v1 = street[i]!;
        // Les segments qui longent la place ne sont pas des rues.
        if (this.plaza !== null && contains(this.plaza.shape, v0) && contains(this.plaza.shape, v1)) continue;
        if (!segments.some((seg) => seg.start === v0 && seg.end === v1)) segments.push({ start: v0, end: v1 });
      }
    };
    for (const street of this.streets) cut2segments(street);
    for (const road of this.roads) cut2segments(road);

    this.arteries = [];
    while (segments.length > 0) {
      const seg = segments.pop()!;
      let attached = false;
      for (const a of this.arteries) {
        if (a[0] === seg.end) {
          a.unshift(seg.start);
          attached = true;
          break;
        } else if (last(a) === seg.start) {
          a.push(seg.end);
          attached = true;
          break;
        }
      }
      if (!attached) this.arteries.push([seg.start, seg.end]);
    }
  }

  /** Fusionne les sommets trop proches (moins de 8) des parcelles de la ville. */
  private optimizeJunctions(): void {
    const patchesToOptimize = this.citadel === null ? this.inner : this.inner.concat([this.citadel]);
    const wards2clean: Patch[] = [];
    for (const w of patchesToOptimize) {
      let index = 0;
      while (index < w.shape.length) {
        const v0 = w.shape[index]!;
        const v1 = w.shape[(index + 1) % w.shape.length]!;
        if (v0 !== v1 && Pt.distance(v0, v1) < 8) {
          for (const w1 of this.patchByVertex(v1)) {
            if (w1 !== w) {
              w1.shape[w1.shape.indexOf(v1)] = v0;
              wards2clean.push(w1);
            }
          }
          v0.addEq(v1);
          v0.scaleEq(0.5);
          remove(w.shape, v1);
        }
        index++;
      }
    }

    // Les sommets en double.
    for (const w of wards2clean) {
      for (let i = 0; i < w.shape.length; i++) {
        const v = w.shape[i]!;
        let dupIdx: number;
        while ((dupIdx = w.shape.indexOf(v, i + 1)) !== -1) w.shape.splice(dupIdx, 1);
      }
    }
  }

  private createWards(): void {
    const alea = this.alea;
    const unassigned = this.inner.slice();
    if (this.plaza !== null) {
      this.plaza.ward = new Market(this, this.plaza);
      remove(unassigned, this.plaza);
    }

    // Les quartiers des portes, dans la ville.
    for (const gate of this.border!.gates) {
      for (const patch of this.patchByVertex(gate)) {
        if (patch.withinCity && patch.ward === null && alea.bool(this.wall === null ? 0.2 : 0.5)) {
          patch.ward = new GateWard(this, patch);
          remove(unassigned, patch);
        }
      }
    }

    const wards = WARDS.slice();
    // Un peu de mélange.
    for (let i = 0; i < Math.trunc(wards.length / 10); i++) {
      const index = alea.int(0, wards.length - 1);
      const tmp = wards[index]!;
      wards[index] = wards[index + 1]!;
      wards[index + 1] = tmp;
    }

    // Les quartiers intérieurs.
    while (unassigned.length > 0) {
      const type = wards.shift() ?? TAUDIS;
      let bestPatch: Patch;
      if (type.noter === undefined) {
        do bestPatch = alea.pick(unassigned);
        while (bestPatch.ward !== null);
      } else {
        const noter = type.noter;
        bestPatch = minBy(unassigned, (patch) => (patch.ward === null ? noter(this, patch) : Number.POSITIVE_INFINITY));
      }
      bestPatch.ward = type.creer(this, bestPatch);
      remove(unassigned, bestPatch);
    }
    this.imposeTemple();

    // Les faubourgs devant les portes de la muraille.
    if (this.wall !== null) {
      for (const gate of this.wall.gates) {
        if (alea.bool(1 / (this.nPatches - 5))) continue;
        for (const patch of this.patchByVertex(gate)) {
          if (patch.ward === null) {
            patch.withinCity = true;
            patch.ward = this.shanty ? new Slum(this, patch) : new GateWard(this, patch);
          }
        }
      }
    }

    // Le rayon de la ville, puis la campagne.
    this.cityRadius = 0;
    for (const patch of this.patches) {
      if (patch.withinCity) {
        for (const v of patch.shape) this.cityRadius = Math.max(this.cityRadius, v.length);
      } else if (patch.ward === null) {
        patch.ward = alea.bool(0.2) && compactness(patch.shape) >= 0.7 ? new Farm(this, patch) : new Ward(this, patch);
      }
    }
  }

  /** Le temple que dit Azgaar (V3.2-130) : garanti au meilleur endroit, ou remplacé par des artisans. */
  private imposeTemple(): void {
    if (this.temple === undefined) return;
    const temples = this.inner.filter((p) => p.ward instanceof Cathedral);
    if (this.temple && temples.length === 0) {
      const libres = this.inner.filter((p) => p !== this.plaza);
      const horsPortes = libres.filter((p) => !(p.ward instanceof GateWard));
      const candidats = horsPortes.length > 0 ? horsPortes : libres;
      if (candidats.length === 0) return;
      const best = minBy(candidats, (p) => Cathedral.rateLocation(this, p));
      best.ward = new Cathedral(this, best);
    } else if (!this.temple) {
      for (const p of temples) p.ward = new CraftsmenWard(this, p);
    }
  }

  private buildGeometry(): void {
    for (const patch of this.patches) patch.ward!.createGeometry();
  }

  getNeighbour(patch: Patch, v: Pt): Patch | null {
    const nxt = next(patch.shape, v);
    for (const p of this.patches) if (findEdge(p.shape, nxt, v) !== -1) return p;
    return null;
  }

  getNeighbours(patch: Patch): Patch[] {
    return this.patches.filter((p) => p !== patch && borders(p.shape, patch.shape));
  }

  /** Un quartier est « enclos » s'il est de la ville et entouré de la ville. */
  isEnclosed(patch: Patch): boolean {
    return patch.withinCity && (patch.withinWalls || this.getNeighbours(patch).every((p) => p.withinCity));
  }
}
