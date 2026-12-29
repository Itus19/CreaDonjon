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

/**
 * V4-248 — les marques qui s'éteignent : celles de la créature dont le tour commence, et celles d'une source qui n'est
 * plus en jeu (tombée, partie, renvoyée) : son prochain tour ne viendra pas, et sans ça le blocage ne finirait jamais.
 */
export function marquesDeSoinsEteintes(conditions: readonly string[], p: { entrant: string | null; enJeu: (sourceId: string) => boolean }): string[] {
  return conditions.filter((c) => {
    if (!c.startsWith(PREFIXE_SOINS_BLOQUES)) return false;
    const source = c.slice(PREFIXE_SOINS_BLOQUES.length);
    return source === p.entrant || !p.enJeu(source);
  });
}

/** V4-248 — les états sans aucune marque de soins bloqués : le combat est fini. */
export function sansSoinsBloques(conditions: readonly string[]): string[] {
  return conditions.filter((c) => !c.startsWith(PREFIXE_SOINS_BLOQUES));
}

/** L'action d'une créature qui empêche les soins à la touche (texte français du Manuel, ou anglais du SRD). */
export function bloqueLesSoinsALaTouche(texte: string): boolean {
  return /ne peut (?:pas|plus) regagner (?:de |des )?points de vie|can(?:'|’)t regain Hit Points/i.test(texte);
}

/** Le fait, le même à l'écran, au journal et au récit. */
export function phraseDeSoinBloque(nom: string): string {
  return `${nom} ne peut pas regagner de points de vie pour l'instant : le soin ne prend pas.`;
}
