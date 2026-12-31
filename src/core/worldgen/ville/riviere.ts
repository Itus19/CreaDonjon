import { SeededRng } from "../../dice/rng";
import { deriveSeed } from "../seed";
import type { PlanPoint } from "./planDeVille";
import { ecartDeDirection, vecteurDe, type SiteDeVille } from "./site";

/**
 * V5-13 (specs/generation-du-monde.md §12.8) — le fleuve d'une ville : il
 * entre et sort par les côtés que dit la carte, évite la place et la
 * citadelle, coupe les rues, qui le passent par un pont, et garde ses quais
 * libres de maisons. Écrit d'après la méthode (une eau qui divise la ville,
 * des ponts, des quais), sans rien reprendre d'un autre outil. Pur.
 */

type Ligne = readonly PlanPoint[];

export interface Fleuve {
  readonly axe: Ligne;
  /** La bande d'eau, un contour fermé. */
  readonly lit: Ligne;
  /** Un pont par rue qui le passe : ses deux bouts, sur les rives. */
  readonly ponts: readonly (readonly [PlanPoint, PlanPoint])[];
  /** Les deux rives, dans la ville seulement. */
  readonly quais: readonly Ligne[];
  readonly largeur: number;
}

/** L'eau et le bord de l'eau restent libres de maisons sur cette largeur de chaque côté, en mètres. */
export const LARGEUR_DU_QUAI = 4;
const ESSAIS = 40;
const POINTS = 24;

const arrondi = (v: number) => Math.round(v * 10) / 10;
const dist = (a: PlanPoint, b: PlanPoint) => Math.hypot(a.x - b.x, a.y - b.y);

export function distanceAuSegment(p: PlanPoint, a: PlanPoint, b: PlanPoint): number {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const l2 = dx * dx + dy * dy;
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2));
  return dist(p, { x: a.x + t * dx, y: a.y + t * dy });
}

export function distanceALaLigne(p: PlanPoint, ligne: Ligne): number {
  let d = Number.POSITIVE_INFINITY;
  for (let i = 1; i < ligne.length; i++) d = Math.min(d, distanceAuSegment(p, ligne[i - 1]!, ligne[i]!));
  return d;
}

function croisement(a: PlanPoint, b: PlanPoint, c: PlanPoint, d: PlanPoint): PlanPoint | null {
  const [rx, ry, sx, sy] = [b.x - a.x, b.y - a.y, d.x - c.x, d.y - c.y];
  const det = rx * sy - ry * sx;
  if (Math.abs(det) < 1e-9) return null;
  const t = ((c.x - a.x) * sy - (c.y - a.y) * sx) / det;
  const u = ((c.x - a.x) * ry - (c.y - a.y) * rx) / det;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? { x: a.x + t * rx, y: a.y + t * ry } : null;
}

/** Un polygone que la ligne touche ou frôle à moins de `marge`. */
export function toucheLaLigne(forme: Ligne, ligne: Ligne, marge: number): boolean {
  if (forme.some((p) => distanceALaLigne(p, ligne) < marge)) return true;
  for (let i = 0; i < forme.length; i++) {
    const [a, b] = [forme[i]!, forme[(i + 1) % forme.length]!];
    for (let k = 1; k < ligne.length; k++) if (croisement(a, b, ligne[k - 1]!, ligne[k]!)) return true;
  }
  return false;
}

/** Une courbe de l'entrée à la sortie, par un point de passage : une Bézier du second degré, prolongée tout droit. */
function courbe(entree: PlanPoint, passage: PlanPoint, sortie: PlanPoint): PlanPoint[] {
  const tire = { x: 2 * passage.x - (entree.x + sortie.x) / 2, y: 2 * passage.y - (entree.y + sortie.y) / 2 };
  return Array.from({ length: POINTS + 1 }, (_, k) => {
    const t = k / POINTS;
    const [a, b, c] = [(1 - t) ** 2, 2 * t * (1 - t), t * t];
    return { x: a * entree.x + b * tire.x + c * sortie.x, y: a * entree.y + b * tire.y + c * sortie.y };
  });
}

/** La ligne écartée de `d` mètres sur sa gauche (négatif : sur sa droite). */
function parallele(ligne: Ligne, d: number): PlanPoint[] {
  return ligne.map((p, i) => {
    const [a, b] = [ligne[Math.max(0, i - 1)]!, ligne[Math.min(ligne.length - 1, i + 1)]!];
    const l = dist(a, b) || 1;
    return { x: p.x + ((b.y - a.y) * d) / l, y: p.y - ((b.x - a.x) * d) / l };
  });
}

/** La longueur d'une rue sous l'eau, moins ce que vaut un passage franc : ce qu'une rue perd à longer le fleuve. */
function noyee(rue: Ligne, axe: Ligne, demi: number): number {
  let sous = 0;
  for (let i = 1; i < rue.length; i++) {
    const [a, b] = [rue[i - 1]!, rue[i]!];
    const pas = Math.max(1, Math.ceil(dist(a, b) / 4));
    for (let k = 0; k < pas; k++) {
      const t = (k + 0.5) / pas;
      if (distanceALaLigne({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }, axe) < demi) sous += dist(a, b) / pas;
    }
  }
  return Math.max(0, sous - 4 * demi);
}

/**
 * Le fleuve de cette ville. Parmi quarante lits possibles, il prend celui qui
 * ne passe ni sur la place ni sur la citadelle, noie le moins de rues, et reste
 * au plus près du cœur : une ville de fleuve s'y est bâtie pour lui.
 */
export function tracerLeFleuve(p: { seed: number; river: NonNullable<SiteDeVille["river"]>; rayon: number; streets: readonly Ligne[]; interdits: readonly Ligne[] }): Fleuve {
  const rng = new SeededRng(deriveSeed(p.seed, "ville", "fleuve"));
  const { rayon } = p;
  // Un fleuve ne mange pas la ville : au plus un quart de son rayon.
  const largeur = arrondi(Math.min(p.river.width, Math.max(5, rayon / 4)));
  const demi = largeur / 2;
  const [de, vers] = [vecteurDe(p.river.from), vecteurDe(p.river.to)];
  const droit = ecartDeDirection(p.river.from, p.river.to) > 150;
  const bissectrice = { x: de.x + vers.x, y: de.y + vers.y };
  const l = Math.hypot(bissectrice.x, bissectrice.y) || 1;
  // Le côté où l'on s'écarte du cœur : en travers du courant, ou vers le creux du coude.
  const cote = droit ? { x: -(vers.y - de.y) / 2, y: (vers.x - de.x) / 2 } : { x: bissectrice.x / l, y: bissectrice.y / l };

  let mieux: { axe: PlanPoint[]; note: number } | null = null;
  for (let k = 0; k < ESSAIS; k++) {
    const ecart = (0.1 + 0.85 * (rng.nextInt(1000) / 1000)) * rayon * (rng.nextInt(2) === 0 ? 1 : -1);
    const biais = (rng.nextInt(1000) / 1000 - 0.5) * 0.5 * rayon;
    const passage = { x: cote.x * ecart + de.x * biais, y: cote.y * ecart + de.y * biais };
    const axe = courbe({ x: de.x * rayon * 1.6 + passage.x * 0.5, y: de.y * rayon * 1.6 + passage.y * 0.5 }, passage, { x: vers.x * rayon * 1.6 + passage.x * 0.5, y: vers.y * rayon * 1.6 + passage.y * 0.5 });
    const interdit = p.interdits.filter((f) => toucheLaLigne(f, axe, demi + LARGEUR_DU_QUAI)).length;
    const note = interdit * 10 * rayon + 2 * p.streets.reduce((s, r) => s + noyee(r, axe, demi), 0) + distanceALaLigne({ x: 0, y: 0 }, axe) * 0.5;
    if (mieux === null || note < mieux.note) mieux = { axe, note };
  }
  // Il vient de plus loin que le plan, et y retourne.
  const milieu = mieux!.axe;
  const axe = [{ x: milieu[0]!.x + de.x * rayon * 1.6, y: milieu[0]!.y + de.y * rayon * 1.6 }, ...milieu, { x: milieu[milieu.length - 1]!.x + vers.x * rayon * 1.6, y: milieu[milieu.length - 1]!.y + vers.y * rayon * 1.6 }].map((q) => ({ x: arrondi(q.x), y: arrondi(q.y) }));

  const rond = (ligne: Ligne) => ligne.map((q) => ({ x: arrondi(q.x), y: arrondi(q.y) }));
  const [gauche, droite] = [rond(parallele(axe, demi)), rond(parallele(axe, -demi))];
  const ponts: [PlanPoint, PlanPoint][] = [];
  for (const rue of p.streets) {
    for (let i = 1; i < rue.length; i++) {
      for (let k = 1; k < axe.length; k++) {
        const [a, b] = [rue[i - 1]!, rue[i]!];
        const x = croisement(a, b, axe[k - 1]!, axe[k]!);
        if (!x || ponts.some(([u, v]) => dist(x, { x: (u.x + v.x) / 2, y: (u.y + v.y) / 2 }) < largeur)) continue;
        // Un pont va droit d'une rive à l'autre, même quand la rue arrive de biais.
        const [c, d] = [axe[k - 1]!, axe[k]!];
        const lg = dist(c, d) || 1;
        const n = { x: -(d.y - c.y) / lg, y: (d.x - c.x) / lg };
        const long = demi + 2;
        ponts.push([{ x: arrondi(x.x + n.x * long), y: arrondi(x.y + n.y * long) }, { x: arrondi(x.x - n.x * long), y: arrondi(x.y - n.y * long) }]);
      }
    }
  }
  const dansLaVille = (ligne: Ligne) => ligne.filter((q) => Math.hypot(q.x, q.y) <= rayon);
  return { axe, lit: [...gauche, ...[...droite].reverse()], ponts, quais: [gauche, droite].map(dansLaVille).filter((q) => q.length > 1), largeur };
}
