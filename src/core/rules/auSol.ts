import { CONTACT_METRES, distance, type Point } from "./geometry";
import { pieceCourante, type SceneState } from "./scene";

/**
 * V4-180 (esquisse C, choix de l'auteur) — ce que le personnage a lâché (Injonction « Lâche ») reste au sol,
 * dans le lieu et la pièce où il l'a lâché. L'objet ne quitte pas son sac (il reste à lui, déséquipé) : la scène
 * retient seulement qu'il est par terre, pour la ligne « Au sol, ici » et son bouton « Ramasser ». Pur.
 */
export interface ObjetAuSol {
  entityId: string;
  itemId: string;
  label: string;
  locationId: string;
  room: string | null;
  /** Sur le plan, la place où il est tombé (aux pieds de qui l'a lâché). */
  point?: Point;
}

/** Au plus autant d'objets au sol que la scène en garde (une borne, comme ses autres listes). */
export const AU_SOL_MAX = 40;

export function poserAuSol(scene: SceneState, entityId: string, objets: readonly { itemId: string; label: string; point?: Point }[]): SceneState {
  const room = pieceCourante(scene);
  const autres = (scene.auSol ?? []).filter((o) => !(o.entityId === entityId && objets.some((x) => x.itemId === o.itemId)));
  const poses: ObjetAuSol[] = objets.map((o) => ({ entityId, itemId: o.itemId, label: o.label, locationId: scene.locationId, room, ...(o.point ? { point: o.point } : {}) }));
  return { ...scene, auSol: [...autres, ...poses].slice(-AU_SOL_MAX) };
}

/** Ce que ce personnage a lâché là où il se tient. */
export function auSolIci(scene: SceneState, entityId: string): { itemId: string; label: string }[] {
  const room = pieceCourante(scene);
  return (scene.auSol ?? []).filter((o) => o.entityId === entityId && o.locationId === scene.locationId && o.room === room).map((o) => ({ itemId: o.itemId, label: o.label }));
}

export function retirerDuSol(scene: SceneState, entityId: string, itemId: string): SceneState {
  const reste = (scene.auSol ?? []).filter((o) => !(o.entityId === entityId && o.itemId === itemId));
  const sans: SceneState = { ...scene };
  delete sans.auSol;
  return reste.length > 0 ? { ...sans, auSol: reste } : sans;
}

/**
 * Un PNJ n'a pas d'inventaire d'objets : ce qu'il lâche (Injonction « Lâche ») se note « ses armes », une entrée
 * par PNJ, avec la place où il se tenait.
 */
export const ARMES_DU_PNJ = "armes-du-pnj";

export function armesDuPnjAuSol(scene: SceneState, entityId: string): ObjetAuSol | null {
  return (scene.auSol ?? []).find((o) => o.entityId === entityId && o.itemId === ARMES_DU_PNJ) ?? null;
}

/**
 * Ramasser un objet est l'interaction gratuite du tour (SRD 5.2.1, « Interagir avec les objets ») : à ses pieds,
 * il le reprend sans rien dépenser. Poussé ou déplacé loin de là, il doit d'abord y retourner. Sans place retenue
 * (pas de plan), l'objet est à ses pieds.
 */
export function repriseDesArmes(lacher: Point | undefined, position: Point | undefined): "a_portee" | "loin" {
  if (!lacher || !position) return "a_portee";
  return distance(lacher, position) <= CONTACT_METRES + 0.01 ? "a_portee" : "loin";
}

/** Ce qui est au sol dans la pièce où se tient le personnage, avec sa place : ce que le plan dessine. */
export function auSolDeLaPiece(scene: SceneState): (ObjetAuSol & { point: Point })[] {
  const room = pieceCourante(scene);
  return (scene.auSol ?? []).filter((o): o is ObjetAuSol & { point: Point } => o.point !== undefined && o.locationId === scene.locationId && o.room === room);
}
