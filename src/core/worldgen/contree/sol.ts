import { SOL } from "./codes";
import { culturesDuPays, pousseEnVerger } from "../../nature/carteDuPays";
import type { ReliefDeNature } from "../../nature/reserve";
import { reliefDe } from "../../economie/familles";
import { BIOMES, type Biome } from "../biomes";
import { fertiliteDe } from "../milieu";
import { deriveSeed } from "../seed";
import { EAU, LOIN, type Eaux } from "./eau";
import type { CelluleDuMonde, MondeDeLaContree } from "./monde";
import { KM_DE_L_OASIS, KM_PRES_DE_L_EAU, REGLAGES } from "./reglages";
import type { Terrain } from "./terrain";
import { bruit, hasard } from "./trace";
import type { Voies } from "./voies";

/**
 * V5-11, rang 4 (§12.3) — ce qui couvre chaque case d'une cellule. Le sol
 * sauvage vient du terrain, donc continu ; les champs et les pâtures suivent
 * la part des ruraux de la cellule, connue au palier Monde. Les champs vont
 * aux cases fertiles près de l'eau et des voies, les pâtures aux pentes, et
 * le bois reste là où personne ne défriche.
 */
export { SOL };
export const SOLS = Object.keys(SOL) as (keyof typeof SOL)[];

export interface Sols {
  /** `SOL.hors` pour une case d'une autre cellule. */
  sol: Uint8Array;
  /** Ce que la campagne cultive, par clé du catalogue de la nature. */
  cultures: string[];
}
export interface Socle {
  terrain: Terrain;
  eaux: Eaux;
  voies: Voies;
}

/** La part des cases boisées de chaque biome, sur cent. */
const BOISEMENT: Readonly<Record<Biome, number>> = {
  marine: 10,
  hot_desert: 0,
  cold_desert: 0,
  savanna: 15,
  grassland: 12,
  tropical_seasonal_forest: 75,
  temperate_deciduous_forest: 72,
  tropical_rainforest: 92,
  temperate_rainforest: 88,
  taiga: 80,
  tundra: 3,
  glacier: 0,
  wetland: 30,
};
/** Au-dessus de ces pentes (m/km), la roche affleure ; on ne laboure plus ; on ne mène plus de bêtes. */
const PENTE_DE_ROCHE = 260;
const PENTE_DU_LABOUR: Readonly<Record<CelluleDuMonde["regime"], number>> = { plaine: 60, collines: 110, montagne: 170, desert: 90 };
const PENTE_DE_PATURE = 320;
/** Sous cette moyenne de l'année, la neige reste ; au-dessus de l'autre, un champ mûrit. */
const FROID_DE_NEIGE = -6;
const FROID_DU_LABOUR = -3;
/** Ce que pèse la proximité d'une eau ou d'une voie, devant la fertilité (de 0 à 1,3). */
const PRES_POUR_LE_LABOUR = 1.1;
/** Un arpent sur douze porte des arbres ou des ceps, si le pays en connaît. */
const PART_DES_VERGERS = 1 / 12;

export function batirLeSol(monde: MondeDeLaContree, numero: number, socle: Socle): Sols {
  const { terrain: t, eaux, voies } = socle;
  const c = monde.cellules[numero]!;
  const n = t.cellule.length;
  const sol = new Uint8Array(n);
  const [gBois, gSable, gChamp, gCase] = ["bois", "sable", "champs", "case"].map((x) => deriveSeed(monde.graine, "contree", "sol", x)) as [number, number, number, number];
  const siennes: number[] = [];
  const { l, i0, j0 } = t.cadre;
  const x = (k: number) => i0 + (k % l) + 0.5;
  const y = (k: number) => j0 + Math.floor(k / l) + 0.5;
  for (let k = 0; k < n; k++) {
    if (t.cellule[k] !== numero) continue;
    if (eaux.eau[k] !== EAU.aucune) {
      sol[k] = SOL.eau;
      continue;
    }
    sol[k] = sauvage(k);
    siennes.push(k);
  }
  function sauvage(k: number): number {
    const biome = BIOMES[t.biome[k]!]!;
    if (biome === "glacier" || t.temperature[k]! < FROID_DE_NEIGE) return SOL.neige;
    if (t.pente[k]! > PENTE_DE_ROCHE) return SOL.roche;
    const tache = (bruit(gBois, x(k), y(k), 6) * 0.7 + bruit(gBois, x(k), y(k), 2) * 0.3 + 1) / 2;
    if (biome === "wetland" && eaux.toute[k]! <= 3 + tache * 6 && t.pente[k]! < 60) return SOL.marais;
    if (biome === "hot_desert" || biome === "cold_desert") {
      if (eaux.douce[k]! <= 1) return SOL.lande;
      return bruit(gSable, x(k), y(k), 9) > (biome === "hot_desert" ? 0.25 : -0.1) ? SOL.roche : SOL.sable;
    }
    // Au bord d'une eau plate et pluvieuse, un marais par endroits.
    if (eaux.toute[k] === 1 && t.pluie[k]! > 40 && t.pente[k]! < 15 && tache > 0.62) return SOL.marais;
    // `tache` se serre autour de 0,5 : on l'étale pour que la part boisée soit celle du biome.
    return Math.min(1, Math.max(0, 0.5 + (tache - 0.5) * 2.2)) * 100 < BOISEMENT[biome] ? SOL.bois : SOL.lande;
  }

  if (c.ruraux === 0) return { sol, cultures: [] };
  const reglage = REGLAGES[c.regime];
  const ville = c.pays === null ? undefined : monde.villes.get(c.pays);
  const pres = (d: number) => Math.max(0, 1 - d / LOIN);
  const auDesert = c.regime === "desert";

  const labours = siennes.filter((k) => {
    if (t.temperature[k]! < FROID_DU_LABOUR || t.pente[k]! > PENTE_DU_LABOUR[c.regime] || sol[k] === SOL.neige || sol[k] === SOL.roche && !auDesert) return false;
    return !auDesert || eaux.douce[k]! <= KM_DE_L_OASIS;
  });
  const noteDuLabour = (k: number) => {
    const fertile = fertiliteDe({ ...(c.lieu ? { relief: c.lieu.relief!, eauVoisine: eaux.douce[k]! <= KM_PRES_DE_L_EAU, marais: sol[k] === SOL.marais } : {}), biome: BIOMES[t.biome[k]!]!, T: t.temperature[k]!, P: t.pluie[k]!, riviere: eaux.douce[k]! <= 1, altitude: t.altitude[k]!, cotiere: false });
    const deLaVille = ville ? 0.5 * Math.exp(-Math.hypot(ville.x - x(k), ville.y - y(k)) / 6) : 0;
    return fertile * (1 - t.pente[k]! / (2 * PENTE_DU_LABOUR[c.regime])) + PRES_POUR_LE_LABOUR * Math.max(pres(eaux.douce[k]!), pres(voies.pres[k]!), 0.6 * pres(eaux.toute[k]!)) + 0.45 * bruit(gChamp, x(k), y(k), 7) + 0.1 * hasard(gCase, i0 + (k % l), j0 + Math.floor(k / l)) + deLaVille;
  };
  const champs = lesMeilleures(labours, noteDuLabour, Math.round((c.ruraux / 100) * reglage.champs));
  for (const k of champs) sol[k] = SOL.champ;

  const relief: ReliefDeNature[] = [];
  const r = reliefDe(c.altitude);
  if (r === "collines") relief.push("hill");
  if (r === "montagne") relief.push("mountain");
  if (c.eauDouce) relief.push("river");
  if (c.aretes.some((a) => monde.cellules[a.voisine]!.eau === 1)) relief.push("coast");
  const cultures = champs.length === 0 ? [] : culturesDuPays({ biome: c.biome, relief });
  // Les vergers et les vignes : les coteaux d'abord, un labour sur douze.
  if (cultures.some(pousseEnVerger)) for (const k of lesMeilleures(champs, (k) => t.pente[k]!, Math.round(champs.length * PART_DES_VERGERS))) sol[k] = SOL.verger;

  const herbages = siennes.filter((k) => sol[k] !== SOL.champ && sol[k] !== SOL.verger && sol[k] !== SOL.neige && t.pente[k]! <= PENTE_DE_PATURE && (!auDesert || eaux.douce[k]! <= KM_PRES_DE_L_EAU));
  const noteDeLHerbe = (k: number) => 0.4 * Math.min(1, t.pente[k]! / 60) + (sol[k] === SOL.lande ? 0.4 : 0) + 0.3 * pres(eaux.douce[k]!) + 0.3 * bruit(gChamp, x(k), y(k), 5) + 0.3 * pres(voies.pres[k]!);
  for (const k of lesMeilleures(herbages, noteDeLHerbe, Math.round((c.ruraux / 100) * reglage.patures))) sol[k] = SOL.pature;
  return { sol, cultures: cultures.map((p) => p.key) };
}

/** Les `combien` mieux notées ; à égalité, la première dans l'ordre du quadrillage. */
export function lesMeilleures(rangs: readonly number[], note: (k: number) => number, combien: number): number[] {
  if (combien <= 0) return [];
  return rangs
    .map((k) => [k, note(k)] as const)
    .sort((a, b) => b[1] - a[1] || a[0] - b[0])
    .slice(0, combien)
    .map(([k]) => k);
}
