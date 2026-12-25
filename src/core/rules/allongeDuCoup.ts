import { allongeEnMetres } from "./armesEtArmures";
import type { Point } from "./geometry";
import type { Taille } from "./tailles";
import { PROPRIETE_MAINS_NUES } from "./moine";

/**
 * V4-197 — l'allonge d'une attaque au corps à corps du personnage, mesurée sur le plan : 1,50 m, 3 m avec la propriété
 * Allonge, plus ce que sa fiche ajoute à son propre tour (Rossée de racines : 3 m avec une arme lourde ou polyvalente,
 * cible `reach.own_turn.heavy_versatile`). La distance se compte en cases (la diagonale d'une case vaut une case, comme
 * sur le quadrillage), jusqu'au bord de l'espace de la cible (une créature Grande occupe deux cases). Fonctions PURES.
 */
export const CIBLE_ALLONGE_A_SON_TOUR = "reach.own_turn.heavy_versatile";

/** Le demi-côté de l'espace d'une créature au-delà de sa case centrale, en mètres (Grande : 0,75 m). */
export function rayonDeLEspace(taille: Taille | null | undefined): number {
  const cases = taille === "large" ? 2 : taille === "huge" ? 3 : taille === "gargantuan" ? 4 : 1;
  return ((cases - 1) / 2) * 1.5;
}

/**
 * L'allonge de cette arme pour ce coup : la propriété Allonge, et le bonus de la fiche à son tour pour une arme lourde
 * ou polyvalente. V4-197 (Harmonisation élémentaire, `reach.unarmed`) : `bonusMainsNuesM` pour une frappe à mains nues.
 */
export function allongeDuCoup(p: { arme: { properties: readonly string[]; isRanged: boolean }; sonTour: boolean; bonusASonTourM: number; bonusMainsNuesM?: number }): number {
  const lourdeOuPolyvalente = p.arme.properties.some((x) => x === "heavy" || x === "versatile" || x.startsWith("versatile"));
  const mainsNues = p.arme.properties.includes(PROPRIETE_MAINS_NUES) ? (p.bonusMainsNuesM ?? 0) : 0;
  return allongeEnMetres(p.arme.properties) + (p.sonTour && lourdeOuPolyvalente && !p.arme.isRanged ? p.bonusASonTourM : 0) + mainsNues;
}

/** La distance du coup, en cases du quadrillage (mètres), jusqu'au bord de l'espace de la cible. */
export function distanceDuCoup(de: Point, vers: Point, rayonCibleM = 0): number {
  return Math.max(0, Math.max(Math.abs(vers.x - de.x), Math.abs(vers.y - de.y)) - rayonCibleM);
}

/** Hors d'allonge ? Rend la distance et l'allonge pour la phrase, ou `null` quand le coup porte (ou sans positions). */
export function horsDAllonge(p: { de: Point | null; vers: Point | null; allongeM: number; rayonCibleM?: number }): { distanceM: number; allongeM: number } | null {
  if (!p.de || !p.vers) return null;
  const d = distanceDuCoup(p.de, p.vers, p.rayonCibleM ?? 0);
  return d > p.allongeM + 0.05 ? { distanceM: d, allongeM: p.allongeM } : null;
}

/** « 4,5 m » */
export const metres = (n: number): string => `${String(Math.round(n * 10) / 10).replace(".", ",")} m`;
