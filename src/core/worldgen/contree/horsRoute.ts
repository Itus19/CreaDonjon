import { BIOMES } from "../biomes";
import { BIOME_TERRAIN, dominantTerrain, type TravelTerrain } from "../../voyage/terrain";
import type { Contree } from "./assemblage";
import { caseDe, rangDe } from "./cadre";
import { coutDuPas, moindreCout } from "./chemins";

/**
 * V5-11 (§12.3, « Quitter la route ») — aller d'une case à une autre de la
 * contrée : au moindre coût, par les chemins quand il y en a, et la durée
 * vient du terrain qui domine le trajet, lu case par case.
 */
export interface PasDeMarche {
  i: number;
  j: number;
  terrain: TravelTerrain;
}
export interface Marche {
  /** Du départ à l'arrivée, les deux compris. */
  cases: PasDeMarche[];
  km: number;
  /** Le terrain dominant du trajet (SRD) : c'est lui qui donne le rythme, donc la durée, comme sur les autres liens. */
  terrain: TravelTerrain;
}

/** Au kilomètre, une pente de plus de tant de mètres se marche comme une montagne, comme une colline. */
const PENTE_DE_MONTAGNE = 200;
const PENTE_DE_COLLINE = 90;

export function terrainDeLaCase(c: Contree, k: number): TravelTerrain {
  if (c.pente[k]! >= PENTE_DE_MONTAGNE) return "mountain";
  if (c.pente[k]! >= PENTE_DE_COLLINE) return "hill";
  return BIOME_TERRAIN[BIOMES[c.biome[k]!]!];
}

/** Le chemin d'une case à l'autre dans la contrée assemblée ; `null` si l'on ne peut pas y aller à pied. */
export function marcheVers(c: Contree, de: { i: number; j: number }, vers: { i: number; j: number }): Marche | null {
  const [depart, but] = [rangDe(c.cadre, de.i, de.j), rangDe(c.cadre, vers.i, vers.j)];
  if (depart < 0 || but < 0) return null;
  const { avant } = moindreCout(c.cadre, [depart], (k) => coutDuPas(c, k));
  if (avant[but] === -2) return null;
  const rangs: number[] = [];
  for (let k = but; k >= 0; k = avant[k]!) rangs.unshift(k);
  const cases = rangs.map((k): PasDeMarche => ({ ...caseDe(c.cadre, k), terrain: terrainDeLaCase(c, k) }));
  // Les pas suivent le quadrillage par les côtés : une diagonale compte deux pas pour 1,4 km.
  let km = 0;
  for (let k = 1; k < cases.length; k++) {
    const [a, b, d] = [cases[k - 1]!, cases[k]!, cases[k + 1]];
    const coin = d !== undefined && a.i !== d.i && a.j !== d.j && (b.i === a.i) !== (b.i === d.i);
    km += coin ? Math.SQRT2 : 1;
    if (coin) k++;
  }
  return { cases, km: Math.max(1, Math.round(km * 10) / 10), terrain: dominantTerrain(cases.map((x) => x.terrain)) ?? "grassland" };
}
