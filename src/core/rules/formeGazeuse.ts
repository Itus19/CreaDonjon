import { MARQUE_FORME_GAZEUSE } from "./zones";

/**
 * V4-195 (Forme gazeuse) — le nuage de brume se glisse par les ouvertures les plus étroites, et les liquides sont
 * pour lui des surfaces solides. Ce que le moteur en tire : une porte fermée, même à clé ou sous Verrou magique, ne
 * l'arrête pas (il passe par les interstices, sans jet : `fineDc`) ; il n'entre pas dans l'eau et la glace fine ne cède
 * pas sous lui (`milieuSolo`) ; sur le plan, l'eau peinte se traverse sans nager (`combatPositions`).
 */
export function sousFormeGazeuse(etats: readonly string[]): boolean {
  return etats.includes(MARQUE_FORME_GAZEUSE);
}
