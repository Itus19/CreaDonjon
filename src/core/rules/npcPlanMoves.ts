import { CONTACT_METRES, distance, feetToPlanMetres, type Point } from "./geometry";
import { coverBetween } from "./planCover";
import { longueurDuTrace, walkDistances, walkPath, type TerrainDuPlan } from "./planPaths";
import { freePlaces } from "./scenePositions";
import type { CoverLevel, SpacePlan } from "../worldgen/spacePlan";

/**
 * V3.2-127 (ADR 0132) — où un PNJ va sur le plan pendant son tour, en
 * fonctions PURES. La tactique (`tactiqueDuPnj`, ADR 0122) choisit quoi
 * faire ; ces fonctions disent où : aller au contact de sa cible, à pied
 * droite et sans dépasser sa vitesse, ou, pour un tireur à découvert, gagner
 * l'abri le plus proche d'où il peut encore tirer. La distance parcourue est
 * celle d'un chemin à pied qui contourne les meubles (`planPaths`).
 */

const DEFAULT_SPEED_METRES = 9;

/** La vitesse au sol d'une fiche allégée (« 9 m », « 30 ft. ») ; 9 m si elle ne se lit pas. */
export function speedInMetres(speed: string): number {
  const m = /(\d+(?:[.,]\d+)?)\s*(m|ft|pi)/i.exec(speed);
  if (!m) return DEFAULT_SPEED_METRES;
  const n = Number(m[1]!.replace(",", "."));
  return m[2]!.toLowerCase() === "m" ? n : feetToPlanMetres(n);
}

const arrondi = (n: number) => Math.round(n * 10) / 10;

/** Vers sa cible : au contact s'il l'atteint à pied, sinon la place libre la plus proche d'elle à portée de sa vitesse. */
export function moveToward(
  plan: SpacePlan,
  at: Record<string, Point>,
  actorId: string,
  targetId: string,
  metres: number,
  /** V4-91 : le terrain (difficile, allure) ; `metres` est alors un coût en mouvement, comme le rendu. */
  terrain?: TerrainDuPlan,
): { point: Point; metres: number; contact: boolean } | null {
  const from = at[actorId];
  const target = at[targetId];
  if (!from || !target) return null;
  if (distance(from, target) <= CONTACT_METRES + 1e-9) return { point: from, metres: 0, contact: true };
  const walk = walkDistances(plan, from, terrain);
  let contact: { point: Point; metres: number } | null = null;
  for (const p of freePlaces(plan, at, actorId)) {
    if (distance(p, target) > CONTACT_METRES + 1e-9) continue;
    const d = walk(p);
    if (d <= metres + 1e-9 && (!contact || d < contact.metres)) contact = { point: p, metres: d };
  }
  if (contact) return { point: contact.point, metres: arrondi(contact.metres), contact: true };
  const pas = closestReachable(plan, at, actorId, target, metres, walk, terrain);
  if (!pas) return null;
  return { point: pas.point, metres: arrondi(pas.metres), contact: distance(pas.point, target) <= CONTACT_METRES + 1e-9 };
}

/**
 * Vers un point du plan (une place déjà choisie : le contact, un repère) :
 * il y arrive si le chemin à pied tient dans `metres`, sinon il s'arrête à la
 * place libre, à sa portée, d'où le reste du chemin est le plus court. Sert
 * au PJ en combat, qui ne va pas plus loin que sa vitesse en un tour.
 */
export function stepToward(
  plan: SpacePlan,
  at: Record<string, Point>,
  actorId: string,
  dest: Point,
  metres: number,
  /**
   * V4-91 : le terrain (difficile, allure, espaces barrés). `metres` est alors
   * le mouvement qui reste, et le `metres` rendu le mouvement dépensé ;
   * `longueur` dit la distance vraiment parcourue.
   */
  terrain?: TerrainDuPlan,
): { point: Point; metres: number; reached: boolean; longueur: number } | null {
  const from = at[actorId];
  if (!from) return null;
  const walk = walkDistances(plan, from, terrain);
  const longueur = (vers: Point, cout: number) => (terrain ? longueurDuTrace(walkPath(plan, from, vers, terrain)) : arrondi(cout));
  const d0 = walk(dest);
  if (d0 <= metres + 1e-9) return { point: dest, metres: arrondi(d0), reached: true, longueur: longueur(dest, d0) };
  const pas = closestReachable(plan, at, actorId, dest, metres, walk, terrain);
  return pas ? { point: pas.point, metres: arrondi(pas.metres), reached: false, longueur: longueur(pas.point, pas.metres) } : { point: from, metres: 0, reached: false, longueur: 0 };
}

/**
 * La place libre à portée de pied d'où il reste le moins de chemin jusqu'à
 * `dest` ; `null` si aucune ne rapproche. Un point hors d'atteinte (enclos) :
 * on se rapproche à vol d'oiseau.
 */
function closestReachable(
  plan: SpacePlan,
  at: Record<string, Point>,
  actorId: string,
  dest: Point,
  metres: number,
  walk: (p: Point) => number,
  terrain?: TerrainDuPlan,
): { point: Point; metres: number } | null {
  const from = at[actorId]!;
  const back = walkDistances(plan, dest, terrain);
  const reste = (p: Point) => {
    const d = back(p);
    return d === Number.POSITIVE_INFINITY ? distance(p, dest) : d;
  };
  let best: { point: Point; metres: number } | null = null;
  let bestReste = reste(from);
  for (const p of freePlaces(plan, at, actorId)) {
    const d = walk(p);
    if (d > metres + 1e-9) continue;
    const r = reste(p);
    if (r < bestReste - 1e-9) {
      best = { point: p, metres: d };
      bestReste = r;
    }
  }
  return best;
}

/** Un tireur à découvert face à `threatId` : l'abri demi ou trois quarts le plus proche, à portée de sa vitesse. `null` s'il est déjà à l'abri ou n'en trouve pas. */
export function seekCover(
  plan: SpacePlan,
  at: Record<string, Point>,
  actorId: string,
  threatId: string,
  metres: number,
  /** V4-182 : le terrain (difficile, espaces barrés) ; `metres` est alors un coût en mouvement. */
  terrain?: TerrainDuPlan,
): { point: Point; metres: number; level: CoverLevel } | null {
  const from = at[actorId];
  const threat = at[threatId];
  if (!from || !threat) return null;
  if (coverBetween(plan, threat, from) !== "none") return null;
  const walk = walkDistances(plan, from, terrain);
  let best: { point: Point; metres: number; level: CoverLevel } | null = null;
  for (const p of freePlaces(plan, at, actorId)) {
    const d = walk(p);
    if (d > metres + 1e-9 || (best && d >= best.metres)) continue;
    const level = coverBetween(plan, threat, p);
    // Un abri total cache aussi la cible : il ne pourrait plus tirer.
    if (level === "half" || level === "three_quarters") best = { point: p, metres: d, level };
  }
  return best ? { ...best, metres: arrondi(best.metres) } : null;
}

/**
 * V4-184 — la vitesse de nage d'une fiche allégée (« 10 ft., Swim 60 ft. », « 3 m, nage 18 m ») ; `null` : elle ne
 * nage pas.
 */
export function vitesseDeNage(speed: string): number | null {
  const m = /(?:swim|nage)\s*(\d+(?:[.,]\d+)?)\s*(m|ft|pi)/i.exec(speed);
  if (!m) return null;
  const n = Number(m[1]!.replace(",", "."));
  return m[2]!.toLowerCase() === "m" ? n : feetToPlanMetres(n);
}

/** V4-184 — la vitesse de vol d'une fiche allégée (« 20 ft., Fly 120 ft. », « 6 m, vol 36 m ») ; `null` : elle ne vole pas. */
export function vitesseDeVol(speed: string): number | null {
  const m = /(?:fly|vol)\s*(\d+(?:[.,]\d+)?)\s*(m|ft|pi)/i.exec(speed);
  if (!m) return null;
  const n = Number(m[1]!.replace(",", "."));
  return m[2]!.toLowerCase() === "m" ? n : feetToPlanMetres(n);
}

/**
 * V4-184 — s'éloigner d'une menace (la pieuvre qui lâche son encre) : la place libre à portée de pied la plus
 * loin de `threatId`, à vol d'oiseau. `null` : aucune place n'éloigne.
 */
export function stepAway(
  plan: SpacePlan,
  at: Record<string, Point>,
  actorId: string,
  threatId: string,
  metres: number,
): { point: Point; metres: number } | null {
  const from = at[actorId];
  const threat = at[threatId];
  if (!from || !threat) return null;
  const walk = walkDistances(plan, from);
  let best: { point: Point; metres: number; loin: number } | null = null;
  let loinDAvant = distance(from, threat);
  for (const p of freePlaces(plan, at, actorId)) {
    const d = walk(p);
    if (d > metres + 1e-9) continue;
    const loin = distance(p, threat);
    if (loin > loinDAvant + 1e-9 || (best && Math.abs(loin - best.loin) < 1e-9 && d < best.metres)) {
      best = { point: p, metres: d, loin };
      loinDAvant = loin;
    }
  }
  return best ? { point: best.point, metres: arrondi(best.metres) } : null;
}
