import type { SceneState } from "../../rules/scene";
import type { Room } from "../../schemas/blocks/rooms";
import { deriveSeed } from "../seed";
import { emboiter, type Emboitement } from "./emboitement";

/** La graine d'un lieu : celle de sa ville et de son identifiant. */
export const graineDuLieu = (scene: Pick<SceneState, "life" | "locationId">): number =>
  deriveSeed(scene.life?.locationId === scene.locationId ? scene.life.settlement.seed : 0, scene.locationId);

/** V5-13 — les pièces du lieu de la scène dans son bâtiment (V5-63 : sauf celles dont la page dit les dimensions) ; `null` quand on n'en connaît pas, ou que sa grande salle est à ciel ouvert. */
export function emboitementDeLaScene(scene: Pick<SceneState, "life" | "locationId" | "batiment">, rooms: readonly Room[], mainExposure?: Room["exposure"]): Emboitement | null {
  const b = scene.batiment;
  if (!b || b.locationId !== scene.locationId || (mainExposure !== undefined && mainExposure !== "indoor")) return null;
  const type = scene.life?.locationId === scene.locationId ? scene.life.placeType : null;
  return emboiter({ enveloppe: { w: b.w, d: b.d, rue: b.street }, type, rooms: rooms.filter((r) => !r.size), seed: graineDuLieu(scene) });
}
