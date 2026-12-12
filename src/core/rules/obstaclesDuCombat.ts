import { z } from "zod";
import type { Point } from "./geometry";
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
export const OBSTACLE_KINDS = ["wall", "three_quarters", "half", "difficult"] as const;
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

const ABRI_DE: Record<ObstacleKind, CoverLevel> = { wall: "total", three_quarters: "three_quarters", half: "half", difficult: "none" };
/** Une ligne qui longe le bord d'une case sans y entrer ne la traverse pas : on la rétrécit d'un rien. */
const RETRAIT = 0.05;

export function caseDe(p: Point): { c: number; r: number } {
  return { c: Math.floor(p.x / CASE_DU_PLAN_M), r: Math.floor(p.y / CASE_DU_PLAN_M) };
}

/** L'abri que les cases peintes et les autres créatures (`creatures`, ni l'attaquant ni la cible) donnent à la cible. */
export function abriParLesObstacles(obstacles: readonly Obstacle[], de: Point, vers: Point, creatures: readonly Point[] = []): CoverLevel {
  const rects = obstacles
    .filter((o) => o.k !== "difficult")
    .map((o) => ({ x: o.c * CASE_DU_PLAN_M + RETRAIT, y: o.r * CASE_DU_PLAN_M + RETRAIT, w: CASE_DU_PLAN_M - 2 * RETRAIT, d: CASE_DU_PLAN_M - 2 * RETRAIT, cover: ABRI_DE[o.k] }));
  return coverBetweenRects(rects, de, vers, creatures);
}

/** Le point est-il sur une case de terrain difficile peinte ? (Lu par le coût du pas, `coutDuPas`.) */
export function surTerrainDifficile(obstacles: readonly Obstacle[], p: Point): boolean {
  const { c, r } = caseDe(p);
  return obstacles.some((o) => o.k === "difficult" && o.c === c && o.r === r);
}
