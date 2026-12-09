import { CONTACT_METRES, distance, type Point } from "./geometry";
import { walkDistances } from "./planPaths";
import { freePlaces } from "./scenePositions";
import type { SpacePlan } from "../worldgen/spacePlan";

/**
 * V4-68 — le DÉPLACEMENT FORCÉ (brique C11 de `docs/briques-de-regles.md`) :
 * une créature poussée ou attirée de X m en ligne droite depuis la source.
 * Ce n'est pas un déplacement de la créature : il ne provoque pas d'attaque
 * d'opportunité (V4-65) et ne coûte rien de son mouvement. Il s'arrête sur un
 * mur, un meuble ou une autre créature.
 *
 * Une seule fonction pour tout le moteur : la bousculade (V4-68, 1,5 m), la
 * botte Poussée (V4-119, 3 m) et les sorts et aptitudes qui poussent ou
 * attirent (V4-113, qui en fera la forme de l'effet `move`).
 *
 * Fonctions PURES. Sur le plan, par les positions ; sans plan, par les zones
 * abstraites (contact, proche, loin) que le combat solo lit vis-à-vis du personnage.
 */

export type SensDuDeplacement = "eloigner" | "attirer";
export type ZoneDeCombat = "engaged" | "near" | "far";

const EPS = 1e-6;
/** Une place gagnée n'est « en ligne droite » que si elle s'écarte peu de la direction de la poussée. */
const ECART_MAX = 0.6;
/** Le chemin à pied ne dépasse pas la ligne droite de plus de ce facteur : rien ne la coupe. */
const DETOUR_MAX = 1.05;

/**
 * La place où la cible arrive, poussée (`eloigner`) ou attirée (`attirer`) de
 * `metres` au plus depuis `sourceId` : la place libre la plus avancée dans la
 * direction, sans rien entre elle et la cible. `arrete` : un obstacle l'a
 * arrêtée avant la distance. `null` : la source ou la cible n'est pas posée.
 */
export function pousserSurLePlan(p: {
  plan: SpacePlan;
  at: Record<string, Point>;
  sourceId: string;
  cibleId: string;
  metres: number;
  sens: SensDuDeplacement;
}): { point: Point; metres: number; arrete: boolean } | null {
  const source = p.at[p.sourceId];
  const cible = p.at[p.cibleId];
  if (!source || !cible) return null;
  if (p.metres <= 0) return { point: cible, metres: 0, arrete: false };
  const ecart = distance(source, cible);
  // Sur la même place : on pousse vers les x croissants (un choix stable, rien de mieux à lire).
  const dir = ecart < EPS ? { x: 1, y: 0 } : { x: (cible.x - source.x) / ecart, y: (cible.y - source.y) / ecart };
  const sens = p.sens === "eloigner" ? 1 : -1;
  // Attirée, elle s'arrête au contact de la source, jamais au-delà.
  const course = p.sens === "attirer" ? Math.min(p.metres, Math.max(0, ecart - CONTACT_METRES)) : p.metres;
  const walk = walkDistances(p.plan, cible);
  let mieux: { point: Point; avance: number; deviation: number } | null = null;
  for (const place of freePlaces(p.plan, p.at, p.cibleId)) {
    const dx = place.x - cible.x;
    const dy = place.y - cible.y;
    const avance = (dx * dir.x + dy * dir.y) * sens;
    if (avance <= EPS || avance > course + EPS) continue;
    const deviation = Math.abs(dx * dir.y - dy * dir.x);
    if (deviation > ECART_MAX) continue;
    const droit = Math.hypot(dx, dy);
    if (walk(place) > droit * DETOUR_MAX + EPS) continue;
    if (!mieux || avance > mieux.avance + EPS || (Math.abs(avance - mieux.avance) <= EPS && deviation < mieux.deviation)) mieux = { point: place, avance, deviation };
  }
  // Rien devant : elle ne bouge pas (un mur, un meuble, une créature).
  if (!mieux) return { point: cible, metres: 0, arrete: true };
  const metres = Math.round(distance(cible, mieux.point) * 10) / 10;
  return { point: mieux.point, metres, arrete: mieux.avance < course - 0.3 };
}

/**
 * Sans plan, la zone de la cible après le déplacement forcé. Les zones sont
 * grossières (contact ≤ 1,5 m, proche ≤ 9 m) : poussée d'au moins 1,5 m, elle
 * quitte le contact ; de 6 m, elle passe de proche à loin. Attirée de 3 m,
 * elle vient de proche au contact ; de 6 m, de loin à proche.
 */
export function zoneApresDeplacementForce(zone: ZoneDeCombat, metres: number, sens: SensDuDeplacement): ZoneDeCombat {
  if (metres <= 0) return zone;
  if (sens === "eloigner") {
    if (zone === "engaged" && metres >= CONTACT_METRES - EPS) return "near";
    if (zone === "near" && metres >= 6 - EPS) return "far";
    return zone;
  }
  if (zone === "near" && metres >= 3 - EPS) return "engaged";
  if (zone === "far" && metres >= 6 - EPS) return "near";
  return zone;
}
