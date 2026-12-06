// Porté de TownGeneratorOS de Watabou (https://github.com/watabou/TownGeneratorOS),
// sous licence GPL-3.0 : `openfl.geom.Point` et `utils/PointExtender.hx`. Voir NOTICE.md.

/**
 * V3.2-130 (ADR 0132, amendement du 6 décembre) — le point du générateur de
 * villes. Il est MUTABLE et comparé par identité : le générateur partage les
 * sommets entre polygones voisins et les déplace en place (lissage des rues,
 * jonctions). Ne jamais copier un sommet sans raison, ni comparer par valeur.
 */
export class Pt {
  constructor(
    public x = 0,
    public y = 0,
  ) {}

  get length(): number {
    return Math.hypot(this.x, this.y);
  }

  clone(): Pt {
    return new Pt(this.x, this.y);
  }

  add(q: Pt): Pt {
    return new Pt(this.x + q.x, this.y + q.y);
  }

  subtract(q: Pt): Pt {
    return new Pt(this.x - q.x, this.y - q.y);
  }

  scale(f: number): Pt {
    return new Pt(this.x * f, this.y * f);
  }

  /** Un nouveau point de même direction et de longueur `length` (`normalize` d'OpenFL). */
  norm(length = 1): Pt {
    const l = this.length;
    return l === 0 ? new Pt(0, 0) : new Pt((this.x * length) / l, (this.y * length) / l);
  }

  rotate90(): Pt {
    return new Pt(-this.y, this.x);
  }

  dot(q: Pt): number {
    return this.x * q.x + this.y * q.y;
  }

  atan(): number {
    return Math.atan2(this.y, this.x);
  }

  set(q: Pt): void {
    this.x = q.x;
    this.y = q.y;
  }

  setTo(x: number, y: number): void {
    this.x = x;
    this.y = y;
  }

  offset(dx: number, dy: number): void {
    this.x += dx;
    this.y += dy;
  }

  addEq(q: Pt): void {
    this.x += q.x;
    this.y += q.y;
  }

  subEq(q: Pt): void {
    this.x -= q.x;
    this.y -= q.y;
  }

  scaleEq(f: number): void {
    this.x *= f;
    this.y *= f;
  }

  static distance(a: Pt, b: Pt): number {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }
}
