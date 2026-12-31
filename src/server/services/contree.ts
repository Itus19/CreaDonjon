import "server-only";
import { placeChain } from "@/src/core/entity-tree/placeChain";
import { siteDuTroncon } from "@/src/core/nature/pays";
import { villeDeLaScene, type SceneState } from "@/src/core/rules/scene";
import type { MarchesGardes } from "@/src/server/services/marche";

/** La ville de la carte dont dépend l'endroit : la plus proche en route, sinon celle de la scène ou d'un lieu parent. */
export function contreeDeLaScene(scene: SceneState, marches: Pick<MarchesGardes, "siteDeLaPage"> | null, liens: Parameters<typeof placeChain>[1]): string | null {
  const troncon = scene.voyage?.troncons[scene.voyage.index];
  if (scene.voyage && troncon) return siteDuTroncon(troncon, scene.voyage.kmFaits);
  const parente = placeChain(scene.locationId, liens).map((id) => marches?.siteDeLaPage.get(id)).find((id) => id !== undefined);
  return villeDeLaScene(scene) ?? parente ?? scene.alentour?.siteId ?? null;
}
