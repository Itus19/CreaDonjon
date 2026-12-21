/**
 * V3.1-2 — Reecrire une fiche maison en place. Les formulaires « Creer
 * un/une… » qui relisaient leurs blocs ont tous cede la place a l'editeur de
 * fiche unique (V4-63) ; reste le calcul des blocs a retirer.
 */

/** Les blocs presents avant et absents de la nouvelle version : a retirer par une surcharge `remove_block`. */
export function blockTypesToRemove(previous: readonly string[], next: readonly string[]): string[] {
  const kept = new Set(next);
  return [...new Set(previous)].filter((blockType) => !kept.has(blockType));
}
