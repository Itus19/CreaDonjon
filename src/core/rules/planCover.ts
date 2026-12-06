import type { Point } from "./geometry";
import { COVER_LEVELS, type CoverLevel, type SpacePlan } from "../worldgen/spacePlan";

/**
 * V3.2-127 (ADR 0132) — l'abri que le mobilier d'un plan d'espace donne à une
 * cible, en fonctions PURES. Règles 2024 : un obstacle entre l'attaquant et
 * la cible donne son abri (demi +2 à la CA, trois quarts +5, total : on ne
 * peut pas la viser directement) ; seul le meilleur compte.
 *
 * Mesure : le segment de l'attaquant à la cible traverse-t-il le rectangle
 * d'un meuble intact ? Un meuble qui contient l'attaquant ou la cible ne
 * compte pas (on ne s'abrite pas derrière la table où l'on est monté). Les
 * créatures entre les deux ne donnent pas encore d'abri.
 */

const RANG: Record<CoverLevel, number> = Object.fromEntries(COVER_LEVELS.map((c, i) => [c, i])) as Record<CoverLevel, number>;
const EPS = 1e-9;

function contains(f: { x: number; y: number; w: number; d: number }, p: Point): boolean {
  return p.x > f.x + EPS && p.x < f.x + f.w - EPS && p.y > f.y + EPS && p.y < f.y + f.d - EPS;
}

/** Le segment [a, b] coupe-t-il le rectangle ? (découpage de Liang-Barsky) */
function segmentHitsRect(a: Point, b: Point, f: { x: number; y: number; w: number; d: number }): boolean {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  let t0 = 0;
  let t1 = 1;
  const edges: [number, number][] = [
    [-dx, a.x - f.x],
    [dx, f.x + f.w - a.x],
    [-dy, a.y - f.y],
    [dy, f.y + f.d - a.y],
  ];
  for (const [p, q] of edges) {
    if (Math.abs(p) < EPS) {
      if (q < 0) return false;
      continue;
    }
    const t = q / p;
    if (p < 0) t0 = Math.max(t0, t);
    else t1 = Math.min(t1, t);
    if (t0 > t1) return false;
  }
  return true;
}

export function coverBetween(plan: SpacePlan, from: Point, to: Point): CoverLevel {
  let best: CoverLevel = "none";
  for (const f of plan.furniture) {
    if (f.broken || f.cover === "none" || RANG[f.cover] <= RANG[best]) continue;
    if (contains(f, from) || contains(f, to)) continue;
    if (segmentHitsRect(from, to, f)) best = f.cover;
  }
  return best;
}

/** Le bonus à la CA d'un abri ; `null` pour un abri total : la cible ne peut pas être visée. */
export function coverAcBonus(level: CoverLevel): number | null {
  switch (level) {
    case "none": return 0;
    case "half": return 2;
    case "three_quarters": return 5;
    case "total": return null;
  }
}
