/**
 * V4-247 (Convocation d'aberration, les Griffes du slaad) — « la cible ne peut pas regagner de points de vie avant le
 * début du prochain tour de l'esprit ». Une marque de ligne, `soins_bloques:<ligne de la source>` : tant qu'elle tient,
 * aucun soin ne prend sur son porteur (le compte du tour, `turn.ts`). Elle tombe au début du tour de sa source.
 */
export const PREFIXE_SOINS_BLOQUES = "soins_bloques:";

export function marqueDeSoinsBloques(sourceId: string): string {
  return `${PREFIXE_SOINS_BLOQUES}${sourceId}`;
}

/** Le porteur peut-il regagner des points de vie ? Non, s'il porte une marque, de qui que ce soit. */
export function soinsBloques(conditions: readonly string[]): boolean {
  return conditions.some((c) => c.startsWith(PREFIXE_SOINS_BLOQUES));
}

/** Les états d'une ligne sans les marques que cette source a posées : son tour commence. */
export function sansLesSoinsBloquesDe(conditions: readonly string[], sourceId: string): string[] {
  const marque = marqueDeSoinsBloques(sourceId);
  return conditions.filter((c) => c !== marque);
}

/** L'action d'une créature qui empêche les soins à la touche (texte français du Manuel, ou anglais du SRD). */
export function bloqueLesSoinsALaTouche(texte: string): boolean {
  return /ne peut (?:pas|plus) regagner (?:de |des )?points de vie|can(?:'|’)t regain Hit Points/i.test(texte);
}
