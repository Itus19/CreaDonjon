/** V4-364 — ce que la frise dit de la vie d'une famille qui règne près du personnage. */
export type VieDeCour = "wedding" | "birth" | "illness";
export const titreDeCour = (quoi: VieDeCour, royaume: string): string =>
  ({
    wedding: `Des noces au sommet : ${royaume} fête l'union de qui règne`,
    birth: `Une naissance dans la famille qui règne (${royaume})`,
    illness: `La maladie garde au lit la personne qui règne (${royaume})`,
  })[quoi];
