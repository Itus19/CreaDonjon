import type { Point } from "./geometry";
import { CASE_DU_PLAN_M, caseDe, type Obstacle } from "./obstaclesDuCombat";
import { MAX_CASES_DE_PIEGE, type CaseDePiege } from "../schemas/blocks/traps";

/**
 * V4-96 (esquisse C, choisie par l'auteur le 17 décembre 2026) — un piège du
 * bloc « Pièges » posé sur le plan d'un combat, en fonctions PURES : les cases
 * qu'on peint, celles qu'un jeton traverse, et les cases d'un piège repéré
 * recopiées dans les obstacles du combat (sorte `trap`), que toute la table voit.
 */

const cle = (c: CaseDePiege) => `${c.c}:${c.r}`;

/** Un clic sur une case : elle entre dans le piège, ou en sort si elle y était. Au-delà du maximum, rien ne s'ajoute. */
export function basculerCase(cases: readonly CaseDePiege[], c: number, r: number): CaseDePiege[] {
  const sans = cases.filter((x) => !(x.c === c && x.r === r));
  if (sans.length !== cases.length) return sans;
  return cases.length >= MAX_CASES_DE_PIEGE ? [...cases] : [...cases, { c, r }];
}

/**
 * Les cases où un jeton entre en allant de `avant` à `apres` (la case d'arrivée
 * comprise, celle de départ non) : on suit la ligne par pas d'un quart de case.
 * `avant` absent (le jeton est posé sur le plan) : seule la case d'arrivée compte.
 */
export function casesTraversees(avant: Point | null, apres: Point): CaseDePiege[] {
  const arrivee = caseDe(apres);
  if (!avant) return [arrivee];
  const depart = caseDe(avant);
  const d = Math.hypot(apres.x - avant.x, apres.y - avant.y);
  const n = Math.max(1, Math.ceil(d / (CASE_DU_PLAN_M / 4)));
  const vues = new Set<string>([cle(depart)]);
  const cases: CaseDePiege[] = [];
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const ici = caseDe({ x: avant.x + (apres.x - avant.x) * t, y: avant.y + (apres.y - avant.y) * t });
    if (vues.has(cle(ici))) continue;
    vues.add(cle(ici));
    cases.push(ici);
  }
  return cases;
}

/** Les pièges (par id) dont un jeton entre sur une case : ni ceux sur lesquels il était déjà, ni deux fois le même. */
export function piegesAuPassage(pieges: readonly { id: string; cases: readonly CaseDePiege[] }[], avant: Point | null, apres: Point): string[] {
  const traversees = new Set(casesTraversees(avant, apres).map(cle));
  const depart = avant ? cle(caseDe(avant)) : null;
  return pieges
    .filter((p) => {
      const siennes = new Set(p.cases.map(cle));
      if (depart && siennes.has(depart)) return false;
      return [...traversees].some((k) => siennes.has(k));
    })
    .map((p) => p.id);
}

/**
 * Les obstacles du combat une fois le piège repéré : ses cases prennent la sorte
 * `trap`, sauf celles qui portent déjà un autre obstacle (un mur reste un mur).
 * `retirer` : les cases `trap` de ce piège s'effacent (il quitte le plan).
 */
export function obstaclesAvecLePiege(obstacles: readonly Obstacle[], cases: readonly CaseDePiege[], retirer = false): Obstacle[] {
  const siennes = new Set(cases.map(cle));
  if (retirer) return obstacles.filter((o) => !(o.k === "trap" && siennes.has(cle(o))));
  const prises = new Set(obstacles.map(cle));
  return [...obstacles, ...cases.filter((x) => !prises.has(cle(x))).map((x) => ({ c: x.c, r: x.r, k: "trap" as const }))];
}
