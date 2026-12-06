import { CONTACT_METRES, distance, feetToPlanMetres, type Point } from "./geometry";
import { coverBetween } from "./planCover";
import { approach, freePlaces } from "./scenePositions";
import type { CoverLevel, SpacePlan } from "../worldgen/spacePlan";

/**
 * V3.2-127 (ADR 0132) — où un PNJ va sur le plan pendant son tour, en
 * fonctions PURES. La tactique (`tactiqueDuPnj`, ADR 0122) choisit quoi
 * faire ; ces fonctions disent où : aller au contact de sa cible, en ligne
 * droite et sans dépasser sa vitesse, ou, pour un tireur à découvert, gagner
 * l'abri le plus proche d'où il peut encore tirer. Les détours autour des
 * meubles ne sont pas calculés : la distance parcourue est à vol d'oiseau.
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

/** Vers sa cible : au contact s'il l'atteint, sinon la place libre la plus proche d'elle à portée de sa vitesse. */
export function moveToward(
  plan: SpacePlan,
  at: Record<string, Point>,
  actorId: string,
  targetId: string,
  metres: number,
): { point: Point; metres: number; contact: boolean } | null {
  const from = at[actorId];
  const target = at[targetId];
  if (!from || !target) return null;
  if (distance(from, target) <= CONTACT_METRES + 1e-9) return { point: from, metres: 0, contact: true };
  const contact = approach(plan, at, actorId, { person: targetId });
  if (contact && contact.metres <= metres + 1e-9) return { point: contact.point, metres: contact.metres, contact: true };
  const pas = stepToward(plan, at, actorId, target, metres);
  if (!pas || pas.metres === 0) return null;
  return { point: pas.point, metres: pas.metres, contact: distance(pas.point, target) <= CONTACT_METRES + 1e-9 };
}

/**
 * Vers un point du plan (une place déjà choisie : le contact, un repère) :
 * il y arrive s'il est à portée de `metres`, sinon il s'arrête à la place
 * libre la plus proche du point qu'il peut atteindre. Sert au PJ en combat,
 * qui ne va pas plus loin que sa vitesse en un tour.
 */
export function stepToward(
  plan: SpacePlan,
  at: Record<string, Point>,
  actorId: string,
  dest: Point,
  metres: number,
): { point: Point; metres: number; reached: boolean } | null {
  const from = at[actorId];
  if (!from) return null;
  const d0 = distance(from, dest);
  if (d0 <= metres + 1e-9) return { point: dest, metres: arrondi(d0), reached: true };
  let best = from;
  let bestD = d0;
  for (const p of freePlaces(plan, at, actorId)) {
    if (distance(from, p) > metres + 1e-9) continue;
    const d = distance(p, dest);
    if (d < bestD) {
      best = p;
      bestD = d;
    }
  }
  return { point: best, metres: arrondi(distance(from, best)), reached: false };
}

/** Un tireur à découvert face à `threatId` : l'abri demi ou trois quarts le plus proche, à portée de sa vitesse. `null` s'il est déjà à l'abri ou n'en trouve pas. */
export function seekCover(
  plan: SpacePlan,
  at: Record<string, Point>,
  actorId: string,
  threatId: string,
  metres: number,
): { point: Point; metres: number; level: CoverLevel } | null {
  const from = at[actorId];
  const threat = at[threatId];
  if (!from || !threat) return null;
  if (coverBetween(plan, threat, from) !== "none") return null;
  let best: { point: Point; metres: number; level: CoverLevel } | null = null;
  for (const p of freePlaces(plan, at, actorId)) {
    const d = distance(from, p);
    if (d > metres + 1e-9 || (best && d >= best.metres)) continue;
    const level = coverBetween(plan, threat, p);
    // Un abri total cache aussi la cible : il ne pourrait plus tirer.
    if (level === "half" || level === "three_quarters") best = { point: p, metres: d, level };
  }
  return best ? { ...best, metres: arrondi(best.metres) } : null;
}
