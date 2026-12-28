import type { SceneState } from "./scene";
import { archetypeParCle, type LifeArchetype } from "../worldgen/archetypes";
import { agendaDe, type LigneAgenda } from "../worldgen/agenda";
import { attachedPeople } from "../worldgen/occupants";
import { position, type AgendaEntry, type LifeCondition } from "../worldgen/position";

/**
 * V4-198 — le repos long d'un PNJ, qui lui rend ses sorts bornés (« 1/Day »), comme au personnage.
 *
 * Il se repose quand sa vie le laisse huit heures d'affilée au repos (`position()`, `archetypes.ts`) : chez
 * lui, la nuit pour une artisane, au sortir de sa nuit de garde pour un garde ; un rendez-vous de son agenda
 * l'interrompt ; en prison ou blessé, il se repose quand même ; parti ailleurs (en fuite, hors de son séjour),
 * il dort la nuit. Sans archétype (« Reste sur place »), il veille de 6 h à 22 h et dort la nuit. Tout est
 * déterministe (sa graine), aucun dé.
 */

/** L'heure où se lève un PNJ sans routine : l'aube, 6 h (en minutes depuis minuit). */
export const AUBE_DU_PNJ = 6 * 60;
/** Son repos long dure 8 heures, comme celui du personnage (`LONG_REST_MIN_MINUTES`). */
export const REPOS_LONG_DU_PNJ = 8 * 60;
/** Au-delà de trois jours sans huit heures de repos, on lui rend ses sorts à l'aube (une vie sans répit). */
const HEURES_SCRUTEES = 72;
/** Ailleurs, il dort de 22 h à 6 h. */
const NUIT = { de: 22, a: 6 };

const JOUR = 24 * 60;

/** Sans archétype : il veille de 6 h à 22 h (hors de chez lui pour `position()`), il dort le reste. */
const VEILLE_DE_JOUR: LifeArchetype = {
  key: "veille_de_jour",
  label: "Reste sur place",
  routine: [{ where: "street", from: AUBE_DU_PNJ / 60, to: NUIT.de, days: "all", chance: 1 }],
  jitter_minutes: 0,
  absence_days_per_10: 0,
};

/** Sa vie, telle que la lit `position()` : sa graine, son archétype (`null` : aucun), son agenda et ses états. */
export interface VieDuPnj {
  seed: number;
  archetype: LifeArchetype | null;
  agenda?: readonly AgendaEntry[];
  conditions?: readonly LifeCondition[];
}

function aubeApresLeRepos(dernier: number): number {
  const auPlusTot = dernier + REPOS_LONG_DU_PNJ;
  const aube = Math.floor(auPlusTot / JOUR) * JOUR + AUBE_DU_PNJ;
  return aube < auPlusTot ? aube + JOUR : aube;
}

/** Cette heure-là compte-t-elle dans son repos ? */
function auRepos(vie: VieDuPnj, jour: number, heure: number): boolean {
  const ou = position({ seed: vie.seed, archetype: vie.archetype ?? VEILLE_DE_JOUR, places: {}, ...(vie.agenda ? { agenda: vie.agenda } : {}), ...(vie.conditions ? { conditions: vie.conditions } : {}) }, { day: jour, hour: heure });
  if (ou.kind === "dead") return true;
  if (ou.kind === "away") return heure >= NUIT.de || heure < NUIT.a;
  if (ou.reason === "agenda") return false;
  return ou.reason === "condition" || ou.where === "home";
}

/**
 * La minute absolue où ses sorts bornés lui reviennent, après son dernier sort borné (`dernier`) : la fin
 * des premières huit heures pleines de repos qui suivent ; `null` : il dort la nuit, se lève à l'aube.
 */
export function retourDesUsages(dernier: number, vie: VieDuPnj | null): number {
  const qui: VieDuPnj = vie ?? { seed: 0, archetype: null };
  const premiere = Math.ceil(dernier / 60);
  let suite = 0;
  for (let h = premiere; h < premiere + HEURES_SCRUTEES; h++) {
    suite = auRepos(qui, Math.floor(h / 24), ((h % 24) + 24) % 24) ? suite + 1 : 0;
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
 * Sa vie lue dans la scène : s'il est attaché au lieu, sa graine et son archétype (la présence par pièce),
 * et son agenda et ses états, tirés de `lignes` (l'agenda complet de la partie, `life_agenda`) ou, sans
 * elles, de l'agenda du lieu que garde la scène (`scene.life.agenda`). `archetype` absent : le service le
 * cherche sur sa page (`vieDesPnj.ts`).
 */
export function vieDansLaScene(scene: SceneState, entityId: string, lignes?: readonly LigneAgenda[]): { seed?: number; archetype?: LifeArchetype; agenda: AgendaEntry[]; conditions: LifeCondition[] } {
  const life = scene.life && scene.life.locationId === scene.locationId ? scene.life : null;
  const o = life ? attachedPeople(life.settlement, { key: life.locationId, type: life.placeType }, scene.time.day, life.workers, life.annee).find((p) => p.entityId === entityId) : undefined;
  const archetype = o ? archetypeParCle(o.archetype) : null;
  const { agenda, conditions } = agendaDe(lignes ?? life?.agenda ?? [], { entityId, ...(o ? { seed: o.seed } : {}) });
  return { agenda, conditions, ...(o && archetype ? { seed: o.seed, archetype } : {}) };
}
