// Porté de TownGeneratorOS de Watabou (https://github.com/watabou/TownGeneratorOS),
// sous licence GPL-3.0 : `towngenerator/building/CurtainWall.hx` et
// `Model.findCircumference`. Voir NOTICE.md.
import type { Model } from "./modele";
import { Patch } from "./patch";
import { Pt } from "./point";
import { contains, findEdge, forEdge, next, prev, setAll, smoothVertex, split, type Polygon } from "./polygon";
import { count, maxBy, replace } from "./tableaux";

/** Une génération ratée : le modèle recommence avec la suite de l'aléa. */
export class VilleRatee extends Error {}

/** Le contour d'un ensemble de parcelles (leurs côtés que nulle autre ne partage). */
export function findCircumference(wards: readonly Patch[]): Polygon {
  if (wards.length === 0) return [];
  if (wards.length === 1) return wards[0]!.shape.slice();

  const A: Pt[] = [];
  const B: Pt[] = [];
  for (const w1 of wards) {
    forEdge(w1.shape, (a, b) => {
      let outerEdge = true;
      for (const w2 of wards) {
        if (findEdge(w2.shape, b, a) !== -1) {
          outerEdge = false;
          break;
        }
      }
      if (outerEdge) {
        A.push(a);
        B.push(b);
      }
    });
  }

  const result: Polygon = [];
  let index = 0;
  do {
    result.push(A[index]!);
    index = A.indexOf(B[index]!);
    // Un contour qui ne se referme pas (parcelles disjointes) : on abandonne ce tirage.
    if (index === -1 || result.length > A.length) throw new VilleRatee("Contour ouvert");
  } while (index !== 0);
  return result;
}

/** Une enceinte : la muraille de la ville, le contour d'une ville ouverte, ou le mur du château. */
export class CurtainWall {
  readonly shape: Polygon;
  readonly segments: boolean[];
  gates: Pt[] = [];
  towers: Pt[] = [];
  // L'original met toujours `real` à vrai ici, quel que soit l'argument : gardé tel quel.
  private readonly real = true;

  constructor(
    real: boolean,
    model: Model,
    private readonly patches: readonly Patch[],
    reserved: readonly Pt[],
  ) {
    if (patches.length === 1) {
      this.shape = patches[0]!.shape;
    } else {
      this.shape = findCircumference(patches);
      // V5-13 : le contour d'un trou entre deux quartiers, pas celui de la ville : on retire. Sans site, l'ancien plan reste tel quel.
      if (model.voies !== null && this.shape.length < 2 * Math.sqrt(patches.length)) throw new VilleRatee("Contour d'un trou");
      if (real) {
        const smoothFactor = Math.min(1, 40 / patches.length);
        setAll(
          this.shape,
          this.shape.map((v) => (reserved.includes(v) ? v : smoothVertex(this.shape, v, smoothFactor))),
        );
      }
    }
    this.segments = this.shape.map(() => true);
    this.buildGates(real, model, reserved);
  }

  private buildGates(real: boolean, model: Model, reserved: readonly Pt[]): void {
    this.gates = [];
    const shape = this.shape;
    const patches = this.patches;

    // Les entrées sont les sommets du mur touchés par plus d'un quartier intérieur,
    // pour qu'une rue puisse les relier au centre.
    const entrances =
      patches.length > 1
        ? shape.filter((v) => !reserved.includes(v) && count(patches, (p) => contains(p.shape, v)) > 1)
        : shape.filter((v) => !reserved.includes(v));
    if (entrances.length === 0) throw new VilleRatee("Bad walled area shape!");
    if (patches.length > 1 && model.voies !== null) {
      this.gatesVersLesVoies(entrances, model, model.voies);
      if (real) for (const gate of this.gates) this.ouvrir(gate, model, reserved);
      if (real) for (const gate of this.gates) gate.set(smoothVertex(shape, gate));
      return;
    }

    do {
      const index = model.alea.int(0, entrances.length);
      const gate = entrances[index]!;
      this.gates.push(gate);

      if (real) this.ouvrir(gate, model, reserved);

      // On retire les entrées voisines : deux portes ne se touchent pas.
      if (index === 0) {
        entrances.splice(0, 2);
        entrances.pop();
      } else if (index === entrances.length - 1) {
        entrances.splice(index - 1, 2);
        entrances.shift();
      } else {
        entrances.splice(index - 1, 3);
      }
    } while (entrances.length >= 3);

    if (this.gates.length === 0) throw new VilleRatee("Bad walled area shape!");

    // On adoucit encore le mur autour des portes.
    if (real) for (const gate of this.gates) gate.set(smoothVertex(shape, gate));
  }

  /** Aucune route ne sort des parcelles fortifiées : on en ouvre une en coupant la parcelle extérieure. */
  private ouvrir(gate: Pt, model: Model, reserved: readonly Pt[]): void {
    const { shape } = this;
    const outerWards = model.patchByVertex(gate).filter((w) => !this.patches.includes(w));
    if (outerWards.length !== 1) return;
    const outer = outerWards[0]!;
    if (outer.shape.length <= 3) return;
    const wall = next(shape, gate).subtract(prev(shape, gate));
    const out = new Pt(wall.y, -wall.x);
    const farthest = maxBy(outer.shape, (v) => {
      if (contains(shape, v) || reserved.includes(v)) return Number.NEGATIVE_INFINITY;
      const dir = v.subtract(gate);
      return dir.dot(out) / dir.length;
    });
    replace(model.patches, outer, split(outer.shape, gate, farthest).map((half) => new Patch(half)));
  }

  /**
   * V5-13 (ajout de CreaDonjon) : une porte face à chaque voie de la carte, puis,
   * dans une grande ville que peu de voies touchent, d'autres du côté des champs.
   * Deux portes ne se touchent jamais ; aucune ne donne sur la mer s'il se peut.
   */
  private gatesVersLesVoies(entrances: readonly Pt[], model: Model, voies: readonly Pt[]): void {
    const { shape } = this;
    const terre = entrances.filter((v) => !model.waterbody.some((w) => contains(w.shape, v)));
    const libres = terre.length > 0 ? terre : entrances;
    const loin = (a: Pt, b: Pt): boolean => {
      const d = Math.abs(shape.indexOf(a) - shape.indexOf(b));
      return Math.min(d, shape.length - d) > 1;
    };
    const cosinus = (v: Pt, d: Pt): number => v.dot(d) / Math.max(1, v.length * d.length);
    const possibles = (): Pt[] => libres.filter((v) => this.gates.every((g) => loin(g, v)));
    for (const d of voies) {
      // Deux voies voisines sortent par la même porte.
      if (this.gates.some((g) => cosinus(g, d) > 0.85)) continue;
      const choix = possibles();
      if (choix.length > 0) this.gates.push(maxBy(choix, (v) => cosinus(v, d)));
    }
    const voulues = this.patches.length >= 24 ? 3 : this.patches.length >= 10 ? 2 : 1;
    while (this.gates.length < voulues) {
      const choix = possibles();
      if (choix.length === 0) break;
      this.gates.push(this.gates.length === 0 ? model.alea.pick(choix) : maxBy(choix, (v) => Math.min(...this.gates.map((g) => Pt.distance(g, v)))));
    }
  }

  buildTowers(): void {
    this.towers = [];
    if (this.real) {
      const len = this.shape.length;
      for (let i = 0; i < len; i++) {
        const t = this.shape[i]!;
        if (!this.gates.includes(t) && (this.segments[(i + len - 1) % len] || this.segments[i])) this.towers.push(t);
      }
    }
  }

  getRadius(): number {
    let radius = 0.0;
    for (const v of this.shape) radius = Math.max(radius, v.length);
    return radius;
  }

  bordersBy(p: Patch, v0: Pt, v1: Pt): boolean {
    const index = this.patches.includes(p) ? findEdge(this.shape, v0, v1) : findEdge(this.shape, v1, v0);
    return index !== -1 && this.segments[index] === true;
  }

  borders(p: Patch): boolean {
    const withinWalls = this.patches.includes(p);
    const length = this.shape.length;
    for (let i = 0; i < length; i++) {
      if (!this.segments[i]) continue;
      const v0 = this.shape[i]!;
      const v1 = this.shape[(i + 1) % length]!;
      const index = withinWalls ? findEdge(p.shape, v0, v1) : findEdge(p.shape, v1, v0);
      if (index !== -1) return true;
    }
    return false;
  }
}
