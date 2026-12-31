import type { Biome } from "../biomes";

/**
 * V5-11 — les réglages de la contrée, d'après les cibles du §12.3 de
 * `specs/generation-du-monde.md`. Une cible manquée se règle ici, jamais par
 * une exception dans un bâtisseur.
 */

/** Les quatre colonnes du tableau des cibles. */
export const REGIMES = ["plaine", "collines", "montagne", "desert"] as const;
export type Regime = (typeof REGIMES)[number];

export interface ReglageDuRegime {
  /** Pour mille ruraux. */
  villages: number;
  hameaux: number;
  /** Les âmes d'un village, d'un hameau : la plus petite et la plus grande. */
  amesDuVillage: readonly [number, number];
  amesDuHameau: readonly [number, number];
  /** Cases pour cent ruraux. */
  champs: number;
  patures: number;
  /** La part des cases de terre qu'on peut labourer, à terre parfaite : elle plafonne les ruraux d'une cellule. */
  labourable: number;
}

export const REGLAGES: Readonly<Record<Regime, ReglageDuRegime>> = {
  plaine: { villages: 3.8, hameaux: 6, amesDuVillage: [150, 250], amesDuHameau: [20, 60], champs: 1.6, patures: 0.75, labourable: 0.55 },
  collines: { villages: 3, hameaux: 9.5, amesDuVillage: [150, 250], amesDuHameau: [25, 60], champs: 2, patures: 1.5, labourable: 0.35 },
  montagne: { villages: 1.6, hameaux: 13, amesDuVillage: [150, 250], amesDuHameau: [35, 60], champs: 1, patures: 3, labourable: 0.06 },
  desert: { villages: 1.6, hameaux: 5, amesDuVillage: [150, 250], amesDuHameau: [30, 60], champs: 0.65, patures: 3.5, labourable: 0.03 },
};

const DESERTS: ReadonlySet<Biome> = new Set(["hot_desert", "cold_desert"]);
const FROIDS: ReadonlySet<Biome> = new Set(["tundra", "glacier"]);
const HERBES: ReadonlySet<Biome> = new Set(["grassland", "savanna"]);
/** Sous cette pluie (0 à 100), une prairie est une steppe sèche. */
const PLUIE_DE_STEPPE = 5;

/** La colonne du tableau dont relève une cellule. `altitudeM` au-dessus de `montagneM` : montagne ; `collinesM` : collines. */
export function regimeDe(p: { biome: Biome; pluie: number; relief: "plaine" | "collines" | "montagne" }): Regime {
  if (p.relief === "montagne" || FROIDS.has(p.biome)) return "montagne";
  if (DESERTS.has(p.biome) || (HERBES.has(p.biome) && p.pluie <= PLUIE_DE_STEPPE)) return "desert";
  if (p.relief === "collines" || (!HERBES.has(p.biome) && p.biome !== "marine")) return "collines";
  return "plaine";
}

/** §12.3 — cinq personnes sur six vivent de la terre. */
export const RURAUX_PAR_CITADIN = 5;

/** Une case d'eau douce ou de voie à moins de tant de km (§12.3). */
export const KM_PRES_DE_L_EAU = 5;
/** Au désert, on ne vit et on ne sème qu'au bord d'une eau douce. */
export const KM_DE_L_OASIS = 2;
