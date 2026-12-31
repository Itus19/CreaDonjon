/**
 * V5-11 — un rectangle de cases du quadrillage d'un kilomètre, posé une fois
 * sur le monde depuis son origine (§12.3) : la case (i, j) est la même quelle
 * que soit la personne qui demande.
 */
export interface Cadre {
  i0: number;
  j0: number;
  l: number;
  h: number;
}

export const cadreDe = (r: { x0: number; y0: number; x1: number; y1: number }, marge = 0): Cadre => {
  const [i0, j0] = [Math.floor(r.x0) - marge, Math.floor(r.y0) - marge];
  return { i0, j0, l: Math.ceil(r.x1) + marge - i0, h: Math.ceil(r.y1) + marge - j0 };
};
export const rectDe = (c: Cadre) => ({ x0: c.i0, y0: c.j0, x1: c.i0 + c.l, y1: c.j0 + c.h });
/** Le rang d'une case dans les colonnes du cadre ; -1 hors du cadre. */
export const rangDe = (c: Cadre, i: number, j: number): number => (i < c.i0 || j < c.j0 || i >= c.i0 + c.l || j >= c.j0 + c.h ? -1 : (j - c.j0) * c.l + (i - c.i0));
export const dansLeCadre = (c: Cadre, p: { i: number; j: number }): boolean => rangDe(c, p.i, p.j) >= 0;
export const caseDe = (c: Cadre, k: number): { i: number; j: number } => ({ i: c.i0 + (k % c.l), j: c.j0 + Math.floor(k / c.l) });

/** Les rangs des voisines par un côté. */
export function voisinesDe(c: Cadre, k: number): number[] {
  const x = k % c.l;
  const out: number[] = [];
  if (x > 0) out.push(k - 1);
  if (x < c.l - 1) out.push(k + 1);
  if (k >= c.l) out.push(k - c.l);
  if (k + c.l < c.l * c.h) out.push(k + c.l);
  return out;
}

/** La distance en cases de chaque case à la plus proche qui répond, plafonnée à `max` (au-delà, `max`). */
export function distances(c: Cadre, source: (k: number) => boolean, max: number): Uint8Array {
  const n = c.l * c.h;
  const d = new Uint8Array(n).fill(max);
  let bord: number[] = [];
  for (let k = 0; k < n; k++) if (source(k)) {
    d[k] = 0;
    bord.push(k);
  }
  for (let pas = 1; pas < max && bord.length > 0; pas++) {
    const suite: number[] = [];
    for (const k of bord) for (const v of voisinesDe(c, k)) if (d[v]! > pas) {
      d[v] = pas;
      suite.push(v);
    }
    bord = suite;
  }
  return d;
}
