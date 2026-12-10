import { CONTACT_METRES, distance, type Point } from "./geometry";
import { zoneApresDeplacementForce, type ZoneDeCombat } from "./deplacementForce";
import { cellOf, planSight } from "./planSight";
import { freePlaces } from "./scenePositions";
import type { SpacePlan } from "../worldgen/spacePlan";

/**
 * V4-113 (brique C12 de `docs/briques-de-regles.md`), d'abord pour la Faveur
 * de déplacement dimensionnel (V4-133) — la TÉLÉPORTATION : « jusqu'à X m,
 * dans un espace inoccupé que vous voyez ». Ce n'est pas un déplacement : pas
 * d'attaque d'opportunité (V4-65), pas de mouvement dépensé, et elle passe
 * par-dessus un obstacle (seule la vue compte).
 *
 * Fonctions PURES, sous trois formes : un point choisi sur le plan de la table
 * (vérifié ici), une place choisie par le moteur dans le plan de la pièce en
 * solo (« près du garde », « loin d'eux »), et sans plan, par les zones.
 */

export type RefusDeTeleportation = "too_far" | "occupied" | "unseen";

const EPS = 1e-6;
/** En solo, l'écart minimal entre la place d'arrivée et chaque créature posée. */
const ESPACE_EN_SOLO = 1;

/** Le point d'arrivée choisi à la table : à la portée, libre (aucune créature à moins d'un contact), et vu. */
export function verifierTeleportation(p: { depuis: Point; vers: Point; porteeM: number; autres: readonly Point[]; voit: boolean }): RefusDeTeleportation | null {
  if (distance(p.depuis, p.vers) > p.porteeM + EPS) return "too_far";
  if (p.autres.some((o) => distance(o, p.vers) < CONTACT_METRES - EPS)) return "occupied";
  if (!p.voit) return "unseen";
  return null;
}

/** Le segment [a, b] traverse-t-il le rectangle (un meuble qui cache la vue) ? La trame de la vue est grossière : on vérifie aussi la ligne exacte (Liang-Barsky). */
function segmentCoupe(a: Point, b: Point, r: { x: number; y: number; w: number; d: number }): boolean {
  let t0 = 0;
  let t1 = 1;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const bords: [number, number][] = [
    [-dx, a.x - r.x],
    [dx, r.x + r.w - a.x],
    [-dy, a.y - r.y],
    [dy, r.y + r.d - a.y],
  ];
  for (const [pp, q] of bords) {
    if (Math.abs(pp) < EPS) {
      if (q < 0) return false;
      continue;
    }
    const t = q / pp;
    if (pp < 0) t0 = Math.max(t0, t);
    else t1 = Math.min(t1, t);
    if (t0 > t1) return false;
  }
  return true;
}

/** Ce que vise la téléportation en solo : près d'un point (une créature, un meuble), ou loin de menaces. */
/** Vu dans la trame de la vue, et la ligne exacte ne traverse aucun meuble qui cache la vue. */
function vuDepuis(plan: SpacePlan, vues: ReadonlySet<number>, moi: Point, q: Point): boolean {
  const cellule = cellOf(plan, q);
  return cellule !== null && vues.has(cellule) && !plan.furniture.some((f) => f.blocksSight && !f.broken && segmentCoupe(moi, q, f));
}

/**
 * V4-133 — le point `vers` du plan de la pièce est-il vu depuis `depuis` ?
 * Dans la pièce, et ni la trame de la vue ni la ligne exacte ne passent un
 * meuble qui cache la vue (un mur, une cloison). La lumière se juge à part.
 */
export function vuDansLaPiece(plan: SpacePlan, depuis: Point, vers: Point): boolean {
  return vuDepuis(plan, planSight(plan, depuis, { range: distance(depuis, vers) + 1 }), depuis, vers);
}

export type ViseeDeTeleportation = { pres: Point } | { loinDe: readonly Point[] };

/**
 * En solo, la place d'arrivée dans le plan de la pièce : une place libre que
 * le personnage voit, à `porteeM` au plus de lui ; la plus proche du point
 * visé, ou celle qui s'écarte le plus des menaces (sans menace : la plus loin
 * de lui). `null` : il n'est pas posé, ou aucune place ne convient.
 */
export function arriveeDansLaPiece(p: { plan: SpacePlan; at: Record<string, Point>; moiId: string; porteeM: number; vise: ViseeDeTeleportation }): Point | null {
  const moi = p.at[p.moiId];
  if (!moi) return null;
  const vues = planSight(p.plan, moi, { range: p.porteeM });
  const autres = Object.entries(p.at).filter(([id]) => id !== p.moiId).map(([, q]) => q);
  const places = freePlaces(p.plan, p.at, p.moiId).filter((q) => {
    const d = distance(moi, q);
    // Un espace inoccupé : à un mètre au moins de chaque créature (l'espace personnel du plan, un demi-mètre, est trop
    // serré ; un contact entier interdirait d'arriver au contact de la personne visée, ce que « près de » demande).
    if (autres.some((o) => distance(o, q) < ESPACE_EN_SOLO - EPS)) return false;
    return d > EPS && d <= p.porteeM + EPS && vuDepuis(p.plan, vues, moi, q);
  });
  if (places.length === 0) return null;
  const vise = p.vise;
  const score = (q: Point): number => {
    if ("pres" in vise) return -distance(q, vise.pres);
    return vise.loinDe.length > 0 ? Math.min(...vise.loinDe.map((m) => distance(q, m))) : distance(q, moi);
  };
  let mieux = places[0]!;
  for (const q of places.slice(1)) if (score(q) > score(mieux) + EPS) mieux = q;
  return mieux;
}

/**
 * Sans plan, les zones vis-à-vis du personnage après la téléportation. Loin :
 * chacun s'éloigne comme d'une poussée de `porteeM` (`zoneApresDeplacementForce`).
 * Près d'une créature : elle passe au contact si la portée l'atteint (proche),
 * sinon d'un cran ; celles qu'il quitte au contact passent à proche.
 */
export function zonesApresTeleportation(zones: Readonly<Record<string, ZoneDeCombat>>, porteeM: number, vise: { pres: string } | { loinDe: readonly string[] }): Record<string, ZoneDeCombat> {
  const out: Record<string, ZoneDeCombat> = { ...zones };
  if ("loinDe" in vise) {
    for (const id of vise.loinDe) if (out[id]) out[id] = zoneApresDeplacementForce(out[id]!, porteeM, "eloigner");
    return out;
  }
  const cible = zones[vise.pres];
  if (!cible) return out;
  for (const [id, z] of Object.entries(zones)) if (id !== vise.pres && z === "engaged") out[id] = "near";
  out[vise.pres] = cible === "far" && porteeM < 18 ? "near" : "engaged";
  return out;
}

/** Ce que la phrase du solo vise : une personne présente, ou loin des menaces. */
export type ButDeTeleportation = { pres: string } | { loin: true };

const sansAccents = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/**
 * En solo, la phrase qui fait se téléporter : « je me téléporte près
 * d'Ysolde », « derrière le garde », « loin d'eux », « mes entrechats ».
 * Un éloignement dit (loin, à l'écart, hors de portée) l'emporte sur un nom ;
 * sans but nommé, c'est loin des menaces (le geste courant : se dégager).
 * Un nom est reconnu par l'un de ses mots de plus de trois lettres.
 */
export function lireTeleportation(text: string, presents: readonly { id: string; nom: string }[]): ButDeTeleportation | null {
  const t = sansAccents(text);
  if (!/\b(me\s+teleport\w*|teleporte-moi|teleportation|entrechats?)\b/.test(t)) return null;
  if (/\b(loin|ecart|eloign\w*|hors\s+de\s+portee|degag\w*|a\s+l'abri)\b/.test(t)) return { loin: true };
  const mots = new Set(t.split(/[^a-z0-9]+/));
  for (const p of presents) {
    if (sansAccents(p.nom).split(/[^a-z0-9]+/).some((m) => m.length > 3 && mots.has(m))) return { pres: p.id };
  }
  return { loin: true };
}
