import type { Avantage } from "./etats";
import { distance, type Point } from "./geometry";

/**
 * V4-197 (Voie du Cœur sauvage) — deux effets qui jouent sur les attaques des AUTRES autour de leur porteur, lus sur le
 * plan au moment du jet :
 * - `ally_attacks.advantage_near_bearer` (Loup) : les alliés du porteur ont l'Avantage contre un ennemi à cette distance
 *   (en mètres) du porteur ; pas le porteur lui-même ;
 * - `enemy_attacks.disadvantage_vs_others` (Lion) : un ennemi à cette distance du porteur a le Désavantage contre toute
 *   cible autre que lui et que tout porteur du même effet.
 * Un porteur Neutralisé ne compte pas ; sans positions, rien. Fonctions PURES.
 */
export const CIBLE_LOUP = "ally_attacks.advantage_near_bearer";
export const CIBLE_LION = "enemy_attacks.disadvantage_vs_others";

export interface PorteurDeFauve {
  cle: string;
  /** Le camp de sa ligne (`is_ally`). */
  camp: boolean;
  pos: Point | null;
  neutralise: boolean;
  /** Les mètres de l'un ou l'autre effet qu'il porte. */
  loupM?: number;
  lionM?: number;
}

/** Les mètres d'un effet dans une liste de modificateurs (le plus grand), ou rien. */
export function metresDeLEffet(modifiers: readonly { target: string; value?: unknown }[], cible: string): number | undefined {
  const vals = modifiers.flatMap((m) => (m.target === cible && typeof m.value === "number" && m.value > 0 ? [m.value] : []));
  return vals.length > 0 ? Math.max(...vals) : undefined;
}

const pres = (a: Point | null, b: Point | null, m: number | undefined) => m !== undefined && a !== null && b !== null && distance(a, b) <= m + 1e-9;

export function fauvesDuCoup(p: {
  attaquant: { cle: string; camp: boolean; pos: Point | null };
  cible: { cle: string; pos: Point | null };
  porteurs: readonly PorteurDeFauve[];
}): { avantage: Avantage; raisons: string[] } {
  const debout = p.porteurs.filter((x) => !x.neutralise);
  const loup = debout.some((x) => x.cle !== p.attaquant.cle && x.cle !== p.cible.cle && x.camp === p.attaquant.camp && pres(x.pos, p.cible.pos, x.loupM));
  const cibleEstUnLion = p.porteurs.some((x) => x.cle === p.cible.cle && x.lionM !== undefined);
  const lion = !cibleEstUnLion && debout.some((x) => x.cle !== p.attaquant.cle && x.camp !== p.attaquant.camp && pres(x.pos, p.attaquant.pos, x.lionM));
  const avantage: Avantage = loup && !lion ? "advantage" : lion && !loup ? "disadvantage" : "normal";
  return { avantage, raisons: [...(loup ? ["un allié au flair de loup près de la cible"] : []), ...(lion ? ["un lion qui gronde au contact"] : [])] };
}
