import { z } from "zod";
import { distance, type Point } from "./geometry";
import { coverBetweenRects } from "./planCover";
import type { CoverLevel } from "../worldgen/spacePlan";

/**
 * V4-161 (ADR 0167) — les obstacles que le MJ peint sur le plan du combat, en
 * fonctions PURES. Une case de 1,50 m (la grille de V4-155) porte une sorte :
 * mur (abri total, la cible ne peut pas être visée), abri important (+5),
 * abri partiel (+2) ou terrain difficile (un mètre en coûte deux). L'abri se
 * mesure comme le mobilier d'un plan d'espace (`planCover.ts`) : la ligne du
 * centre de l'attaquant au centre de la cible, le plus fort gagne, une
 * créature debout sur la ligne donne l'abri partiel. Rien de dérivé n'est
 * stocké : seules les cases peintes vivent en base (`combats.obstacles`).
 */

export const CASE_DU_PLAN_M = 1.5;
/**
 * V4-182 (esquisse A) : l'eau (on y nage), la paroi (on y grimpe), le vide (on ne le traverse qu'en volant ou d'un saut) ;
 * l'obstacle bas (franchi d'un saut avec Athlétisme DD 10, à pied un terrain difficile) et l'obstacle haut (pas de saut
 * par-dessus, à pied il se grimpe). Ni l'un ni l'autre ne donne d'abri : le MJ peint l'abri à part.
 */
/**
 * V4-96 (esquisse C) : `trap`, les cases d'un piège repéré, que toute la table voit. Elle ne se peint pas
 * (le MJ la pose en marquant le piège repéré) ; elle ne gêne ni l'abri, ni le pas, ni la course.
 */
export const OBSTACLE_KINDS = ["wall", "three_quarters", "half", "difficult", "water", "sheer", "void", "low", "high", "trap"] as const;
export type ObstacleKind = (typeof OBSTACLE_KINDS)[number];
/** Le plan va de −1 000 à +1 000 m (`zMetres`) : les cases restent dans ces bornes. */
const BORNE_CASES = Math.ceil(1000 / CASE_DU_PLAN_M);
export const MAX_OBSTACLES = 2000;

export const zObstacle = z
  .object({ c: z.number().int().min(-BORNE_CASES).max(BORNE_CASES), r: z.number().int().min(-BORNE_CASES).max(BORNE_CASES), k: z.enum(OBSTACLE_KINDS) })
  .strict();
export type Obstacle = z.infer<typeof zObstacle>;

export const zObstacles = z
  .array(zObstacle)
  .max(MAX_OBSTACLES)
  .refine((os) => new Set(os.map((o) => `${o.c}:${o.r}`)).size === os.length, { message: "Une case ne porte qu'un obstacle." });

const ABRI_DE: Record<ObstacleKind, CoverLevel> = { wall: "total", three_quarters: "three_quarters", half: "half", difficult: "none", water: "none", sheer: "none", void: "none", low: "none", high: "none", trap: "none" };
/** Une ligne qui longe le bord d'une case sans y entrer ne la traverse pas : on la rétrécit d'un rien. */
const RETRAIT = 0.05;

export function caseDe(p: Point): { c: number; r: number } {
  return { c: Math.floor(p.x / CASE_DU_PLAN_M), r: Math.floor(p.y / CASE_DU_PLAN_M) };
}

/** L'abri que les cases peintes et les autres créatures (`creatures`, ni l'attaquant ni la cible) donnent à la cible. */
export function abriParLesObstacles(obstacles: readonly Obstacle[], de: Point, vers: Point, creatures: readonly Point[] = []): CoverLevel {
  const rects = obstacles
    .filter((o) => ABRI_DE[o.k] !== "none")
    .map((o) => ({ x: o.c * CASE_DU_PLAN_M + RETRAIT, y: o.r * CASE_DU_PLAN_M + RETRAIT, w: CASE_DU_PLAN_M - 2 * RETRAIT, d: CASE_DU_PLAN_M - 2 * RETRAIT, cover: ABRI_DE[o.k] }));
  return coverBetweenRects(rects, de, vers, creatures);
}

/** Le point est-il sur une case de terrain difficile peinte ? (Lu par le coût du pas, `coutDuPas`.) */
export function surTerrainDifficile(obstacles: readonly Obstacle[], p: Point): boolean {
  const { c, r } = caseDe(p);
  return obstacles.some((o) => (o.k === "difficult" || o.k === "low") && o.c === c && o.r === r);
}

const surLaCase = (obstacles: readonly Obstacle[], p: Point, k: ObstacleKind) => {
  const { c, r } = caseDe(p);
  return obstacles.some((o) => o.k === k && o.c === c && o.r === r);
};

/** V4-182 — les mètres du pas `avant`→`apres` passés sur des cases de cette sorte (eau, paroi), échantillonnés tous les 10 cm. */
export function metresSurLesCases(obstacles: readonly Obstacle[], avant: Point, apres: Point, k: ObstacleKind): number {
  const d = Math.hypot(apres.x - avant.x, apres.y - avant.y);
  if (d === 0 || !obstacles.some((o) => o.k === k)) return 0;
  const n = Math.max(1, Math.ceil(d / 0.1));
  let m = 0;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    if (surLaCase(obstacles, { x: avant.x + (apres.x - avant.x) * t, y: avant.y + (apres.y - avant.y) * t }, k)) m += d / n;
  }
  return Math.round(m * 100) / 100;
}

/** V4-182 — le pas passe-t-il au-dessus du vide (ou y finit-il) ? À pied, il ne le peut pas. */
export function traverseLeVide(obstacles: readonly Obstacle[], avant: Point, apres: Point): boolean {
  return surLaCase(obstacles, apres, "void") || metresSurLesCases(obstacles, avant, apres, "void") > 0;
}

/** V4-224 — le point est-il sur une case d'eau peinte ? (Lu pour la Métamorphose du vampire : toute eau peinte compte comme courante.) */
export function surDeLEau(obstacles: readonly Obstacle[], p: Point): boolean {
  return surLaCase(obstacles, p, "water");
}

/** V4-182 — le point est-il au-dessus du vide ? (Un saut ne peut pas y retomber.) */
export function auDessusDuVide(obstacles: readonly Obstacle[], p: Point): boolean {
  return surLaCase(obstacles, p, "void");
}

/**
 * V4-182 (esquisse A) — les obstacles peints sous un saut, entre la case de départ et celle d'arrivée (exclues) :
 * un obstacle haut refuse le saut (`haut`) ; un obstacle bas demande Athlétisme DD 10, et `retour` est la place
 * devant le premier (à mi-case de son bord, jamais derrière le départ) où le jeton revient s'il le heurte.
 */
export function obstaclesSousLeSaut(obstacles: readonly Obstacle[], avant: Point, apres: Point): { haut: boolean; retour: Point | null } {
  const d = Math.hypot(apres.x - avant.x, apres.y - avant.y);
  if (d === 0 || !obstacles.some((o) => o.k === "low" || o.k === "high")) return { haut: false, retour: null };
  const depart = caseDe(avant);
  const arrivee = caseDe(apres);
  const n = Math.max(1, Math.ceil(d / 0.1));
  let haut = false;
  let retour: Point | null = null;
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const p = { x: avant.x + (apres.x - avant.x) * t, y: avant.y + (apres.y - avant.y) * t };
    const k = caseDe(p);
    if ((k.c === depart.c && k.r === depart.r) || (k.c === arrivee.c && k.r === arrivee.r)) continue;
    if (surLaCase(obstacles, p, "high")) haut = true;
    if (retour === null && surLaCase(obstacles, p, "low")) {
      const recul = Math.max(0, t * d - CASE_DU_PLAN_M / 2) / d;
      retour = { x: Math.round((avant.x + (apres.x - avant.x) * recul) * 100) / 100, y: Math.round((avant.y + (apres.y - avant.y) * recul) * 100) / 100 };
    }
  }
  return { haut, retour };
}

/** V4-258 : les cases pleines, qu'une créature intangible traverse sans pouvoir y finir son tour. */
const CASES_PLEINES: readonly ObstacleKind[] = ["wall", "sheer", "high"];

/**
 * V4-258 (Passage intangible) — une créature finit son tour dans la matière : l'espace libre le plus proche, au centre
 * d'une case ni pleine, ni au-dessus du vide, ni occupée. `null` : elle n'est dans aucun objet (ou nulle part où sortir).
 */
export function sortieDeLObjet(obstacles: readonly Obstacle[], ici: Point, autres: readonly Point[]): Point | null {
  if (!CASES_PLEINES.some((k) => surLaCase(obstacles, ici, k))) return null;
  const { c, r } = caseDe(ici);
  const prises = new Set(obstacles.filter((o) => CASES_PLEINES.includes(o.k) || o.k === "void").map((o) => `${o.c}:${o.r}`));
  for (let anneau = 1; anneau <= 40; anneau += 1) {
    const libres: Point[] = [];
    for (let i = -anneau; i <= anneau; i += 1)
      for (let j = -anneau; j <= anneau; j += 1) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== anneau || prises.has(`${c + i}:${r + j}`)) continue;
        const p = { x: (c + i + 0.5) * CASE_DU_PLAN_M, y: (r + j + 0.5) * CASE_DU_PLAN_M };
        if (autres.every((o) => distance(o, p) >= CASE_DU_PLAN_M / 2)) libres.push(p);
      }
    const mieux = libres.sort((a, b) => distance(a, ici) - distance(b, ici))[0];
    if (mieux) return mieux;
  }
  return null;
}

/** Les cases où l'on ne court pas pour prendre son élan (l'eau, la paroi, les obstacles, le vide, le mur). */
const SANS_COURSE: readonly ObstacleKind[] = ["wall", "water", "sheer", "void", "low", "high"];
/** Plus près que ça du centre d'une autre créature, son espace barre la course (une demi-case). */
const RAYON_DES_AUTRES = CASE_DU_PLAN_M / 2 - 0.05;

/**
 * V4-182 (esquisse A, élan) — la course de 3 m que prend un saut avec élan, à l'opposé du saut, depuis la place
 * de départ : où elle mène (`a`), et si elle est libre (ni case sans course, ni autre créature sur le chemin).
 * Le jeton ne recule pas : la trace se dessine pendant le glissé, et le serveur refuse un élan payé sans place.
 */
export function traceDElan(p: { obstacles: readonly Obstacle[]; autres: readonly Point[]; depart: Point; vers: Point; metres?: number }): { de: Point; a: Point; libre: boolean } {
  const metres = p.metres ?? 3;
  const dx = p.depart.x - p.vers.x;
  const dy = p.depart.y - p.vers.y;
  const d = Math.hypot(dx, dy);
  if (d === 0) return { de: p.depart, a: p.depart, libre: true };
  const a = { x: p.depart.x + (dx / d) * metres, y: p.depart.y + (dy / d) * metres };
  const n = Math.ceil(metres / 0.1);
  let libre = true;
  for (let i = 1; i <= n && libre; i++) {
    const q = { x: p.depart.x + ((a.x - p.depart.x) * i) / n, y: p.depart.y + ((a.y - p.depart.y) * i) / n };
    const { c, r } = caseDe(q);
    if (p.obstacles.some((o) => o.c === c && o.r === r && SANS_COURSE.includes(o.k))) libre = false;
    else if (p.autres.some((o) => Math.hypot(o.x - q.x, o.y - q.y) < RAYON_DES_AUTRES)) libre = false;
  }
  return { de: p.depart, a, libre };
}
