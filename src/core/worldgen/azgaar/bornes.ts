/**
 * V3.2-184 — L'âge du monde qu'on peut choisir à l'import d'une carte : de
 * 300 à 2 000 ans d'histoire simulée. À part du convertisseur, pour que
 * l'écran « Nouvelle partie » lise ces bornes sans charger tout l'import
 * (qui ne vient qu'à la lecture d'une carte).
 */
export const WORLD_AGE_MIN = 300;
export const WORLD_AGE_MAX = 2000;

/** V4-266 — un présent libre qui sort des bornes se rejoue avec la graine suivante, au plus tant de fois en tout ; ensuite, le présent de la carte. */
export const ESSAIS_DU_PRESENT = 3;
