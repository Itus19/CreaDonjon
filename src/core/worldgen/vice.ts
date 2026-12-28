/**
 * V4-217 (specs/economie-des-denrees.md §6.2, specs/histoire-du-monde.md
 * §13.5) — les commerces de l'ombre et leur statut légal : deux listes fermées
 * que l'histoire, les prix et le jeu lisent. L'ordre est celui des données
 * gardées : il ne change jamais.
 */
export const COMMERCES_DE_L_OMBRE = ["drugs", "gambling", "brothels", "pits"] as const;
export type CommerceDeLOmbre = (typeof COMMERCES_DE_L_OMBRE)[number];

export const STATUTS_LEGAUX = ["free", "taxed", "regulated", "state_run", "banned"] as const;
export type StatutLegal = (typeof STATUTS_LEGAUX)[number];
export const LIBRE = 0;
export const TAXE = 1;
export const ENCADRE = 2;
export const TENU = 3;
export const INTERDIT = 4;

/** Le prix officiel sous chaque statut ; rien ne se vend librement sous un interdit. */
export const FACTEUR_DU_STATUT: readonly number[] = [1, 1.3, 1.2, 1.5, 1];

/** Ce que pèse le marché noir d'un commerce, par statut : la part de la ville multipliée par ce nombre. */
const PART_AU_NOIR: readonly number[] = [0, 0.3, 0.2, 0.25, 1];

/** La force du marché noir d'un commerce dans une ville (0 à 0,4) : recalculée, jamais gardée. */
export function forceDuMarcheNoir(part: number, statut: number): number {
  return part * (PART_AU_NOIR[statut] ?? 0);
}

/** Le prix au marché noir d'un commerce interdit : × 1,5 à × 3, selon la répression (0 à 1). */
export function facteurDuMarcheNoir(repression: number): number {
  return 1.5 + 1.5 * Math.min(1, Math.max(0, repression));
}

/** Une ville que le résumé ne nomme pas : la part ordinaire de ceux qui consomment, et le poids ordinaire du vice. */
export const PART_ORDINAIRE = { consommateurs: 0.03, vice: 0.06 } as const;
/** À partir de là, la drogue pèse sur une ville. */
export const PART_QUI_PESE = 0.12;
