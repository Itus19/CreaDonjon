import { MAX_SPACE_METRES, type Side } from "../spacePlan";
import type { PlanPoint } from "../ville/planDeVille";

/**
 * V5-13 (specs/generation-du-monde.md §12.6, point 3) — le rectangle orienté
 * qui tient dans l'empreinte d'un bâtiment, et son côté rue. Le bâtiment est
 * tourné au plus court pour que ses murs suivent les axes du plan de pièce : le
 * nord du plan reste au nord, à un demi-quart de tour près. Pur.
 */
export interface Enveloppe {
  /** D'ouest en est, puis du nord au sud, en mètres, au demi-mètre. */
  readonly w: number;
  readonly d: number;
  /** Le côté qui donne sur la rue : la porte d'entrée. */
  readonly rue: Side;
}

const PAS = 0.5;

const dedans = (forme: readonly PlanPoint[], x: number, y: number): boolean => {
  let pair = false;
  for (let i = 0, j = forme.length - 1; i < forme.length; j = i++) {
    const [a, b] = [forme[i]!, forme[j]!];
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) pair = !pair;
  }
  return pair;
};

/** Le plus grand rectangle de cases pleines, en colonnes et en lignes. */
function plusGrandRectangle(cols: number, rows: number, pleine: (c: number, r: number) => boolean): { x: number; y: number; w: number; d: number } {
  let mieux = { x: 0, y: 0, w: 0, d: 0 };
  // Pour chaque ligne, combien de cases pleines se suivent vers le haut ; puis on élargit vers la gauche.
  const hauteurs = new Array<number>(cols).fill(0);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) hauteurs[c] = pleine(c, r) ? hauteurs[c]! + 1 : 0;
    for (let c = 0; c < cols; c++) {
      let bas = hauteurs[c]!;
      for (let g = c; g >= 0 && bas > 0; g--) {
        bas = Math.min(bas, hauteurs[g]!);
        const w = c - g + 1;
        if (w * bas > mieux.w * mieux.d) mieux = { x: g, y: r - bas + 1, w, d: bas };
      }
    }
  }
  return mieux;
}

/** `rue` : le point de la rue le plus proche du bâtiment. */
export function enveloppeDuBatiment(forme: readonly PlanPoint[], rue: PlanPoint): Enveloppe {
  let angle = 0;
  let long = -1;
  forme.forEach((a, k) => {
    const b = forme[(k + 1) % forme.length]!;
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    if (l > long) [long, angle] = [l, Math.atan2(b.y - a.y, b.x - a.x)];
  });
  const quart = Math.PI / 2;
  angle -= quart * Math.round(angle / quart);
  const [cos, sin] = [Math.cos(-angle), Math.sin(-angle)];
  const tourner = (p: PlanPoint): PlanPoint => ({ x: p.x * cos - p.y * sin, y: p.x * sin + p.y * cos });
  const droite = forme.map(tourner);
  const [xs, ys] = [droite.map((p) => p.x), droite.map((p) => p.y)];
  const [x0, y0] = [Math.min(...xs), Math.min(...ys)];
  const cases = (long: number) => Math.max(1, Math.round(long / PAS));
  const [cols, rows] = [cases(Math.max(...xs) - x0), cases(Math.max(...ys) - y0)];
  // Le milieu de chaque case suffit : un mur de biais mord d'un quart de mètre au plus.
  const r = plusGrandRectangle(cols, rows, (c, l) => dedans(droite, x0 + (c + 0.5) * PAS, y0 + (l + 0.5) * PAS));
  const vers = tourner(rue);
  const dx = (vers.x - x0) / PAS - (r.x + r.w / 2);
  const dy = (vers.y - y0) / PAS - (r.y + r.d / 2);
  const enTravers = Math.abs(dx) / Math.max(1, r.w) > Math.abs(dy) / Math.max(1, r.d);
  const cote: Side = enTravers ? (dx > 0 ? "east" : "west") : dy > 0 ? "south" : "north";
  const metres = (n: number) => Math.min(MAX_SPACE_METRES, Math.max(PAS, n * PAS));
  return { w: metres(r.w), d: metres(r.d), rue: cote };
}
