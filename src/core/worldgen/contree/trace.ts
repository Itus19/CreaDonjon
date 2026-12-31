import { deriveSeed } from "../seed";

/**
 * V5-11 (specs/generation-du-monde.md §12.3) — ce qui passe d'une cellule du
 * monde à l'autre : le bruit et les tracés froissés. Rien ici ne connaît la
 * cellule qui demande : la même case, le même tronçon rendent toujours la même
 * chose, et c'est ce qui raccorde les bords. Fonctions pures.
 */

/** Un point en kilomètres, depuis l'origine de la carte. */
export interface PointKm {
  x: number;
  y: number;
}

/** Un nombre de 0 à 1 (exclu) pour une case : un mélange d'entiers, bien moins cher que `deriveSeed` sur des milliers de cases. */
export function hasard(graine: number, i: number, j: number): number {
  let h = graine ^ Math.imul(i, 0x27d4eb2d) ^ Math.imul(j, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 0x1_0000_0000;
}

const adouci = (t: number) => t * t * (3 - 2 * t);

/** Un bruit continu de -1 à 1, dont les bosses font environ `maille` km. */
export function bruit(graine: number, x: number, y: number, maille: number): number {
  const u = x / maille;
  const v = y / maille;
  const i = Math.floor(u);
  const j = Math.floor(v);
  const fu = adouci(u - i);
  const fv = adouci(v - j);
  const haut = hasard(graine, i, j) * (1 - fu) + hasard(graine, i + 1, j) * fu;
  const bas = hasard(graine, i, j + 1) * (1 - fu) + hasard(graine, i + 1, j + 1) * fu;
  return (haut * (1 - fv) + bas * fv) * 2 - 1;
}

/**
 * La ligne froissée d'un tronçon : son milieu se déplace de côté, puis celui
 * de chaque moitié. `identite` ne nomme que le tronçon, et le tronçon a un
 * sens fixe : les deux cellules qu'il traverse en lisent la même forme.
 */
export function froisser(graine: number, identite: readonly (string | number)[], a: PointKm, b: PointKm, ampleur: number): PointKm[] {
  const longueur = Math.hypot(b.x - a.x, b.y - a.y);
  const racine = deriveSeed(graine, "contree", "trace", ...identite);
  let points: PointKm[] = [a, b];
  let ecart = longueur * ampleur;
  for (let niveau = 0, pas = longueur; pas > 1 && niveau < 8; niveau++, pas /= 2, ecart /= 2) {
    const suite: PointKm[] = [points[0]!];
    for (let k = 1; k < points.length; k++) {
      const [p, q] = [points[k - 1]!, points[k]!];
      const l = Math.hypot(q.x - p.x, q.y - p.y) || 1;
      const d = (hasard(racine, niveau, k) * 2 - 1) * ecart;
      suite.push({ x: (p.x + q.x) / 2 - ((q.y - p.y) / l) * d, y: (p.y + q.y) / 2 + ((q.x - p.x) / l) * d }, q);
    }
    points = suite;
  }
  return points;
}

/** Les cases (i, j) qu'une ligne traverse, dans l'ordre, chacune une fois de suite et toujours voisine de la précédente par un côté. */
export function casesDeLaLigne(points: readonly PointKm[]): [number, number][] {
  const out: [number, number][] = [];
  const poser = (i: number, j: number) => {
    const d = out[out.length - 1];
    if (d && d[0] === i && d[1] === j) return;
    // Un pas en diagonale passe par la case du même rang : une rivière ne se traverse pas par un coin.
    if (d && d[0] !== i && d[1] !== j) out.push([i, d[1]]);
    out.push([i, j]);
  };
  points.forEach((q, k) => {
    const p = points[k - 1] ?? q;
    const n = Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.y - p.y) * 4));
    for (let s = k === 0 ? n : 1; s <= n; s++) poser(Math.floor(p.x + ((q.x - p.x) * s) / n), Math.floor(p.y + ((q.y - p.y) * s) / n));
  });
  return out;
}

/** Le point est-il dans ce contour ? Règle pair-impair. */
export function dansLeContour(contour: readonly PointKm[], x: number, y: number): boolean {
  let dedans = false;
  for (let k = 0, avant = contour.length - 1; k < contour.length; avant = k++) {
    const [a, b] = [contour[k]!, contour[avant]!];
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) dedans = !dedans;
  }
  return dedans;
}
