import type { SceneState } from "./scene";
import { archetypeParCle, type LifeArchetype } from "../worldgen/archetypes";
import { attachedPeople } from "../worldgen/occupants";
import { position } from "../worldgen/position";

/**
 * V4-198 — le repos long d'un PNJ, qui lui rend ses sorts bornés (« 1/Day »), comme au personnage.
 *
 * Avec un archétype de vie (`archetypes.ts`), il se repose quand sa routine le laisse chez lui huit heures
 * d'affilée : la nuit pour un artisan, le matin pour un garde qui sort de sa nuit de garde ou pour un
 * joueur qui rentre de la taverne. Sans archétype (« Reste sur place »), il dort la nuit et se lève à
 * l'aube. Tout est déterministe (sa graine), aucun dé.
 */

/** L'heure où se lève un PNJ sans routine : l'aube, 6 h (en minutes depuis minuit). */
export const AUBE_DU_PNJ = 6 * 60;
/** Son repos long dure 8 heures, comme celui du personnage (`LONG_REST_MIN_MINUTES`). */
export const REPOS_LONG_DU_PNJ = 8 * 60;
/** Au-delà de trois jours sans huit heures chez lui, on lui rend ses sorts à l'aube (une routine sans répit). */
const HEURES_SCRUTEES = 72;

const JOUR = 24 * 60;

/** Sa vie, telle que la lit `position()` : sa graine et son archétype. */
export interface VieDuPnj {
  seed: number;
  archetype: LifeArchetype;
}

/** Sans routine : la première aube qui suit d'au moins 8 heures son dernier sort borné. */
function aubeApresLeRepos(dernier: number): number {
  const auPlusTot = dernier + REPOS_LONG_DU_PNJ;
  const aube = Math.floor(auPlusTot / JOUR) * JOUR + AUBE_DU_PNJ;
  return aube < auPlusTot ? aube + JOUR : aube;
}

/**
 * La minute absolue où ses sorts bornés lui reviennent, après son dernier sort borné (`dernier`) : la fin
 * des premières huit heures pleines qu'il passe chez lui ensuite, d'après sa routine ; sans routine, l'aube.
 */
export function retourDesUsages(dernier: number, vie: VieDuPnj | null): number {
  if (!vie) return aubeApresLeRepos(dernier);
  const premiere = Math.ceil(dernier / 60);
  let suite = 0;
  for (let h = premiere; h < premiere + HEURES_SCRUTEES; h++) {
    const ou = position({ seed: vie.seed, archetype: vie.archetype, places: {} }, { day: Math.floor(h / 24), hour: ((h % 24) + 24) % 24 });
    suite = ou.kind === "place" && ou.where === "home" ? suite + 1 : 0;
    if (suite * 60 >= REPOS_LONG_DU_PNJ) return (h + 1) * 60;
  }
  return aubeApresLeRepos(dernier);
}

/**
 * Les usages bornés d'un PNJ vivent sur sa ligne de combat (`resources_used`) ; la scène les garde jusqu'à
 * son repos long (`usagesPnj` : `retour`, la minute où ils reviennent). Ceux qui ne sont pas encore rendus.
 */
export function usagesAvantLeRepos(entree: { retour: number; cles: Readonly<Record<string, number>> } | undefined, maintenant: number): Record<string, number> {
  return entree && maintenant < entree.retour ? { ...entree.cles } : {};
}

/**
 * Sa vie lue sans requête dans la scène, s'il est attaché au lieu (`scene.life` : graine et archétype de
 * la présence par pièce) ; sinon `null`, et le service la cherche sur sa page (`archetypeDeVie`).
 */
export function vieDansLaScene(scene: SceneState, entityId: string): VieDuPnj | null {
  const life = scene.life;
  if (!life || life.locationId !== scene.locationId) return null;
  const o = attachedPeople(life.settlement, { key: life.locationId, type: life.placeType }, scene.time.day, life.workers).find((p) => p.entityId === entityId);
  const archetype = o ? archetypeParCle(o.archetype) : null;
  return o && archetype ? { seed: o.seed, archetype } : null;
}
