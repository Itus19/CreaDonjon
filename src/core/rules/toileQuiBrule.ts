import { inArea, type AreaPlacement, type Point } from "./geometry";

/**
 * V4-195 (Toile d'araignée, SRD 5.2.1) — « La toile est inflammable. Tout Cube de 1,50 m de toile exposé au feu brûle
 * en 1 round, infligeant 2d4 dégâts de feu à toute créature qui commence son tour dans le feu. » En fonctions PURES.
 *
 * La zone carrée (`flammable`) se découpe en cases de `cell_m` mètres, comptées depuis son coin (i : colonne, j :
 * ligne). Une case exposée au feu porte une marque sur l'objet du sort : `brule:<i>:<j>:<exposant>` tant qu'elle
 * brûle (l'exposant : la ligne de combat qui y a mis le feu), `brule:<i>:<j>` une fois brûlée. Le feu dure un round :
 * il s'éteint au début du tour suivant de l'exposant (`feuxEteints`). Une case brûlée n'est plus de la toile :
 * `dansLaZone` ne la compte plus.
 */
export const MARQUE_BRULE = "brule:";

/** La case d'une toile (SRD : « tout Cube de 1,50 m »), pour le feu d'un sort qui vise une créature. */
export const CASE_DE_TOILE = 1.5;

/** Jusqu'où porte une flamme tenue en main : la case de toile à 1,50 m, plus la demi-case. */
export const PORTEE_DE_LA_FLAMME = 1.5 + CASE_DE_TOILE / 2;

export interface CaseBrulee {
  i: number;
  j: number;
  /** La ligne qui a mis le feu, tant que la case brûle ; `null` : brûlée, éteinte. */
  exposant: string | null;
}

export interface Quadrillage {
  centre: Point;
  /** Le côté du carré, en mètres. */
  size: number;
  /** Le côté d'une case, en mètres. */
  cell: number;
}

/** Le nombre de cases par côté (au moins une). */
export function casesParCote(q: Quadrillage): number {
  return Math.max(1, Math.round(q.size / q.cell));
}

/** La case du point, ou `null` s'il est hors du carré. */
export function caseDuPoint(q: Quadrillage, p: Point): { i: number; j: number } | null {
  const n = casesParCote(q);
  const pas = q.size / n;
  const x = p.x - (q.centre.x - q.size / 2);
  const y = p.y - (q.centre.y - q.size / 2);
  const EPS = 1e-6;
  if (x < -EPS || y < -EPS || x > q.size + EPS || y > q.size + EPS) return null;
  return { i: Math.min(n - 1, Math.max(0, Math.floor(x / pas))), j: Math.min(n - 1, Math.max(0, Math.floor(y / pas))) };
}

/** Les cases du carré et leur centre. */
export function casesDuQuadrillage(q: Quadrillage): { i: number; j: number; centre: Point }[] {
  const n = casesParCote(q);
  const pas = q.size / n;
  const out: { i: number; j: number; centre: Point }[] = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) out.push({ i, j, centre: { x: q.centre.x - q.size / 2 + pas * (i + 0.5), y: q.centre.y - q.size / 2 + pas * (j + 0.5) } });
  return out;
}

/** Les cases brûlées ou en feu, lues dans les états de l'objet du sort. */
export function casesBrulees(conditions: readonly string[]): CaseBrulee[] {
  const out: CaseBrulee[] = [];
  for (const c of conditions) {
    if (!c.startsWith(MARQUE_BRULE)) continue;
    const [i, j, exposant] = c.slice(MARQUE_BRULE.length).split(":");
    const ni = Number(i);
    const nj = Number(j);
    if (!Number.isInteger(ni) || !Number.isInteger(nj)) continue;
    out.push({ i: ni, j: nj, exposant: exposant ? exposant : null });
  }
  return out;
}

export function marqueDeBrulure(c: CaseBrulee): string {
  return `${MARQUE_BRULE}${c.i}:${c.j}${c.exposant ? `:${c.exposant}` : ""}`;
}

/** La case du point est-elle brûlée (en feu ou éteinte) ? Elle n'est plus de la toile. */
export function caseBruleeAuPoint(q: Quadrillage, brulees: readonly CaseBrulee[], p: Point): CaseBrulee | null {
  const c = caseDuPoint(q, p);
  if (!c) return null;
  return brulees.find((b) => b.i === c.i && b.j === c.j) ?? null;
}

/** Le point est-il dans une case qui brûle encore (le feu de ce round) ? */
export function enFeuAuPoint(q: Quadrillage, brulees: readonly CaseBrulee[], p: Point): boolean {
  return caseBruleeAuPoint(q, brulees, p)?.exposant != null;
}

/**
 * Les cases que le feu atteint (`auFeu` : le point est-il dans le feu ? le centre de la case, ou le point exact
 * nommé quand on y met le feu à la main), sauf celles déjà brûlées. Rend les marques à poser.
 */
export function casesExposees(q: Quadrillage, brulees: readonly CaseBrulee[], auFeu: (p: Point) => boolean, exposant: string): CaseBrulee[] {
  return casesDuQuadrillage(q)
    .filter((c) => auFeu(c.centre) && !brulees.some((b) => b.i === c.i && b.j === c.j))
    .map((c) => ({ i: c.i, j: c.j, exposant }));
}

/** La case de toile la plus proche du point (pour « je mets le feu à la toile »), parmi celles qui n'ont pas brûlé. */
export function caseLaPlusProche(q: Quadrillage, brulees: readonly CaseBrulee[], p: Point): { i: number; j: number; centre: Point; distance: number } | null {
  let mieux: { i: number; j: number; centre: Point; distance: number } | null = null;
  for (const c of casesDuQuadrillage(q)) {
    if (brulees.some((b) => b.i === c.i && b.j === c.j)) continue;
    const d = Math.hypot(c.centre.x - p.x, c.centre.y - p.y);
    if (!mieux || d < mieux.distance) mieux = { ...c, distance: d };
  }
  return mieux;
}

/**
 * Au début du tour de `ligneId` : les feux qu'elle a allumés au round d'avant s'éteignent (un round a passé). Rend les
 * marques à retirer et celles à poser (la case reste brûlée), ou rien.
 */
export function feuxEteints(conditions: readonly string[], ligneId: string): { retirer: string[]; poser: string[] } {
  const enFeu = casesBrulees(conditions).filter((c) => c.exposant === ligneId);
  return { retirer: enFeu.map(marqueDeBrulure), poser: enFeu.map((c) => marqueDeBrulure({ ...c, exposant: null })) };
}

/** Toutes les cases sont-elles brûlées ? La toile n'est plus (son objet peut quitter le plan). */
export function toileConsumee(q: Quadrillage, brulees: readonly CaseBrulee[]): boolean {
  return brulees.length >= casesParCote(q) ** 2;
}

/** La phrase « je mets le feu à la toile » (et ses variantes), lue sans IA. */
export function metLeFeuALaToile(texte: string): boolean {
  const t = texte.toLowerCase();
  return /toile/.test(t) && /(mets? le feu|met le feu|enflamm|incendi|br[uû]l|allum)/.test(t);
}

/**
 * Où brûle un sort de zone (Mains brûlantes, Boule de feu) : le point est-il dans son aire ? `null` sans origine
 * (lanceur sans place, point non posé, cône sans direction).
 */
export function auFeuDeLaZone(area: AreaPlacement, lanceur: Point | null, point?: Point, aim?: Point): ((p: Point) => boolean) | null {
  const origine = area.origin === "self" ? lanceur : (point ?? null);
  if (!origine) return null;
  const direction = aim ?? origine;
  if ((area.shape === "cone" || area.shape === "line") && direction.x === origine.x && direction.y === origine.y) return null;
  return (p) => inArea(area, origine, direction, p);
}

/** Où brûle un sort qui vise des créatures (Trait de feu) : la case de chacune (à une demi-case de sa place). */
export function auFeuDesCibles(places: readonly Point[], cell: number): (p: Point) => boolean {
  return (p) => places.some((c) => Math.abs(c.x - p.x) <= cell / 2 && Math.abs(c.y - p.y) <= cell / 2);
}

/** Les nœuds d'un effet font-ils des dégâts de feu (lus sur la charge, avant tout jet) ? */
export function brulent(noeuds: unknown): boolean {
  return JSON.stringify(noeuds ?? null).includes('"damage_type":"fire"');
}

/**
 * Où brûle le sort d'une créature sur le plan, comme `areaTargetsInScene` le pose : sans zone, la case de la cible ;
 * une zone sur la cible (sphère, cube), ou partant du lanceur vers elle (cône, ligne, « Self »). `null` sans places.
 */
export function auFeuSurLePlan(zone: { shape: AreaPlacement["shape"]; size: number; width?: number; origin: AreaPlacement["origin"] } | null, lanceur: Point | null, cible: Point | null): ((pt: Point) => boolean) | null {
  if (!cible) return null;
  if (!zone) return auFeuDesCibles([cible], CASE_DE_TOILE);
  const depuisLui = zone.shape === "cone" || zone.shape === "line" || zone.origin === "self";
  return auFeuDeLaZone({ shape: zone.shape, size: zone.size, ...(zone.width ? { width: zone.width } : {}), origin: depuisLui ? "self" : "point" }, lanceur, cible, cible);
}

/**
 * V4-195 — où brûle le sort de zone qu'un monstre lance à la table, sur les cibles que le MJ a cochées (il ne pose pas
 * de point) : leurs cases, et l'aire du sort posée au centre de ces cibles (ou partant du lanceur vers ce centre, pour
 * un cône ou une ligne). Sans zone, leurs cases seules.
 */
export function auFeuDesCiblesCochees(zone: Parameters<typeof auFeuSurLePlan>[0], lanceur: Point | null, places: readonly Point[]): (pt: Point) => boolean {
  const cases = auFeuDesCibles(places, CASE_DE_TOILE);
  if (!zone || places.length === 0) return cases;
  const centre = { x: places.reduce((s, p) => s + p.x, 0) / places.length, y: places.reduce((s, p) => s + p.y, 0) / places.length };
  const aire = auFeuSurLePlan(zone, lanceur, centre);
  return aire ? (pt) => cases(pt) || aire(pt) : cases;
}
