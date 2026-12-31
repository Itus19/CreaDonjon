import type { SceneState } from "../rules/scene";
import { passagesDeLaScene } from "./passages";
import { villeDesServices, type VilleDesServices } from "./services";

/** V4-351 — ce qui fixe les prix de la ville de la scène, passages du jour compris ; `null` au réglage simple, ou hors d'une ville. */
export function servicesDeLaScene(scene: SceneState): VilleDesServices | null {
  const life = scene.life && scene.life.locationId === scene.locationId ? scene.life : null;
  return life ? villeDesServices(life.settlement, { passages: passagesDeLaScene(scene) }) : null;
}
