/** Profondeur maximale de la remontee `part_of` (taverne → quartier → ville → region → royaume). Borne aussi un cycle mal saisi. */
export const MAX_PLACE_DEPTH = 5;

/**
 * Le lieu courant puis ses parents `part_of`, du plus proche au plus lointain.
 * Déplacé ici depuis `sceneGeneration.ts` (V3.2-40) pour servir aussi à
 * l'enregistrement d'un bloc sans cycle d'import (ADR 0054).
 */
export function placeChain(locationId: string, edges: { source_entity_id: string; target_entity_id: string }[]): string[] {
  const chain = [locationId];
  while (chain.length < MAX_PLACE_DEPTH) {
    const parent = edges.find((e) => e.source_entity_id === chain[chain.length - 1])?.target_entity_id;
    if (!parent || chain.includes(parent)) break;
    chain.push(parent);
  }
  return chain;
}
