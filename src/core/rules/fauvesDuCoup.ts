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
 *
 * V4-197 (Invocation de réplique) — deux effets qui mesurent depuis l'objet de sort que le porteur a posé par la règle
 * de l'effet (sa réplique sur le plan), contre une cible qui n'est pas Aveuglée (« qui voit l'illusion ») :
 * - `self_attacks.advantage_with_own_object` (Distraction) : le porteur a l'Avantage contre une créature à cette
 *   distance de lui ET de son objet ;
 * - `party_attacks.advantage_near_own_object` (Distraction partagée) : le porteur et ses alliés ont l'Avantage contre
 *   une créature à cette distance de son objet.
 */
export const CIBLE_LOUP = "ally_attacks.advantage_near_bearer";
export const CIBLE_LION = "enemy_attacks.disadvantage_vs_others";
export const CIBLE_DISTRACTION = "self_attacks.advantage_with_own_object";
export const CIBLE_DISTRACTION_PARTAGEE = "party_attacks.advantage_near_own_object";

export interface PorteurDeFauve {
  cle: string;
  /** Le camp de sa ligne (`is_ally`). */
  camp: boolean;
  pos: Point | null;
  neutralise: boolean;
  /** Les mètres de l'un ou l'autre effet qu'il porte. */
  loupM?: number;
  lionM?: number;
  /** V4-197 : sa réplique sur le plan (l'objet de sort de la règle de l'effet), et les mètres de chacun des deux effets. */
  objet?: Point | null;
  distractionM?: number;
  partageeM?: number;
}

/** Les mètres d'un effet dans une liste de modificateurs (le plus grand), ou rien. */
export function metresDeLEffet(modifiers: readonly { target: string; value?: unknown }[], cible: string): number | undefined {
  const vals = modifiers.flatMap((m) => (m.target === cible && typeof m.value === "number" && m.value > 0 ? [m.value] : []));
  return vals.length > 0 ? Math.max(...vals) : undefined;
}

const pres = (a: Point | null, b: Point | null, m: number | undefined) => m !== undefined && a !== null && b !== null && distance(a, b) <= m + 1e-9;

export function fauvesDuCoup(p: {
  attaquant: { cle: string; camp: boolean; pos: Point | null };
  cible: { cle: string; pos: Point | null; /** V4-197 : Aveuglée, elle ne voit pas l'illusion. */ aveugle?: boolean };
  porteurs: readonly PorteurDeFauve[];
}): { avantage: Avantage; raisons: string[] } {
  const debout = p.porteurs.filter((x) => !x.neutralise);
  const loup = debout.some((x) => x.cle !== p.attaquant.cle && x.cle !== p.cible.cle && x.camp === p.attaquant.camp && pres(x.pos, p.cible.pos, x.loupM));
  const cibleEstUnLion = p.porteurs.some((x) => x.cle === p.cible.cle && x.lionM !== undefined);
  const lion = !cibleEstUnLion && debout.some((x) => x.cle !== p.attaquant.cle && x.camp !== p.attaquant.camp && pres(x.pos, p.attaquant.pos, x.lionM));
  const voitLIllusion = p.cible.aveugle !== true;
  const distraite =
    voitLIllusion &&
    debout.some(
      (x) =>
        x.cle !== p.cible.cle &&
        x.objet !== undefined &&
        ((x.cle === p.attaquant.cle && pres(x.pos, p.cible.pos, x.distractionM) && pres(x.objet, p.cible.pos, x.distractionM)) ||
          ((x.cle === p.attaquant.cle || x.camp === p.attaquant.camp) && pres(x.objet, p.cible.pos, x.partageeM))),
    );
  const pour = loup || distraite;
  const avantage: Avantage = pour && !lion ? "advantage" : lion && !pour ? "disadvantage" : "normal";
  return {
    avantage,
    raisons: [...(loup ? ["un allié au flair de loup près de la cible"] : []), ...(distraite ? ["une réplique illusoire qui la distrait"] : []), ...(lion ? ["un lion qui gronde au contact"] : [])],
  };
}
