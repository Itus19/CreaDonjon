import { CASE_DU_PLAN_M, type Obstacle, type ObstacleKind } from "./obstaclesDuCombat";
import type { Point } from "./geometry";

/**
 * V4-195 (Toile d'araignée) — la toile qui n'a pas d'appui, en fonctions PURES. Les fils doivent se fixer entre deux
 * masses solides ou s'étendre sur un sol, un mur ou un plafond ; sinon la toile s'effondre et le sort prend fin au
 * début du prochain tour du lanceur. Le plan du combat est vu de dessus : une case sans obstacle est un sol. La
 * toile n'a donc pas d'appui seulement quand toutes les cases sous le cube sont du vide ou de l'eau, et qu'aucun mur,
 * paroi ou obstacle haut ne touche le cube. La zone le déclare (`needs_support`).
 */

export const MARQUE_EFFONDREE = "effondree:";

/** Ce qui n'est pas un sol sous la toile. */
const SANS_SOL: ReadonlySet<ObstacleKind> = new Set(["void", "water"]);
/** Les masses solides où les fils se fixent (un mur, une paroi, un obstacle haut). */
const MASSES: ReadonlySet<ObstacleKind> = new Set(["wall", "sheer", "high"]);

/** Les cases du plan qu'un carré couvre (`marge` : cases de plus tout autour). */
function casesSous(carre: { centre: Point; size: number }, marge: number): { c: number; r: number }[] {
  const EPS = 1e-6;
  const de = (v: number) => Math.floor((v - carre.size / 2 + EPS) / CASE_DU_PLAN_M) - marge;
  const a = (v: number) => Math.floor((v + carre.size / 2 - EPS) / CASE_DU_PLAN_M) + marge;
  const out: { c: number; r: number }[] = [];
  for (let c = de(carre.centre.x); c <= a(carre.centre.x); c++) for (let r = de(carre.centre.y); r <= a(carre.centre.y); r++) out.push({ c, r });
  return out;
}

/** La toile posée là tient-elle ? Un sol sous une de ses cases, ou une masse solide dans le cube ou contre lui. */
export function zoneAppuyee(carre: { centre: Point; size: number }, obstacles: readonly Obstacle[]): boolean {
  const kind = new Map(obstacles.map((o) => [`${o.c}:${o.r}`, o.k]));
  if (casesSous(carre, 0).some(({ c, r }) => !SANS_SOL.has(kind.get(`${c}:${r}`) ?? "difficult"))) return true;
  return casesSous(carre, 1).some(({ c, r }) => MASSES.has(kind.get(`${c}:${r}`) ?? "difficult"));
}

/** La marque posée sur l'objet du sort : la toile finit au début du prochain tour de `ligneId` (le lanceur). */
export function marqueDEffondrement(ligneId: string): string {
  return `${MARQUE_EFFONDREE}${ligneId}`;
}

/** La toile de cet objet s'effondre-t-elle au début du tour de `ligneId` ? */
export function seEffondreAuTourDe(conditions: readonly string[], ligneId: string): boolean {
  return conditions.includes(marqueDEffondrement(ligneId));
}
