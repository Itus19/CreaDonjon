/**
 * V4-214 (spec §13.2) — Les cinq crans du trafic d'une route, du plus vide au
 * plus passant. À part de `mesures.ts`, sans aucun import, pour que la scène et
 * le voyage les lisent sans tirer la simulation.
 *
 * Seuils fixes : comparés à une moyenne du monde, tout serait « ordinaire ».
 * Réglés sur Anteau d'après les cibles du §13.9 (ceux de départ, 300, 1 500 et
 * 6 000, donnaient un tiers de liens fréquentés et aucun grand axe).
 */
export const CRANS_DU_TRAFIC = ["desert", "peu_frequente", "ordinaire", "frequente", "grand_axe"] as const;
export type CranDuTrafic = (typeof CRANS_DU_TRAFIC)[number];
const SEUILS = [50, 1_000, 2_200, 4_500] as const;

export function cranDuTrafic(valeur: number): CranDuTrafic {
  return CRANS_DU_TRAFIC[SEUILS.filter((s) => valeur >= s).length];
}

/** V4-215 — le cran juste au-dessus ; un grand axe le reste. */
export function cranSuivant(cran: CranDuTrafic): CranDuTrafic {
  return CRANS_DU_TRAFIC[Math.min(CRANS_DU_TRAFIC.length - 1, CRANS_DU_TRAFIC.indexOf(cran) + 1)];
}
