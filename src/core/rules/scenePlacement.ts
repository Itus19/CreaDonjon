import type { SpacePlan } from "../worldgen/spacePlan";
import { distance, zoneFromDistance } from "./geometry";
import { pieceCourante, type SceneState } from "./scene";
import type { TriggerZone } from "./triggers";
import { esquissesIci, presentsIci } from "./scenePresence";
import { placeActors } from "./scenePositions";

/**
 * V3.2-125 (ADR 0132 §7) — tenir les positions de la scène à jour avec le plan
 * de la pièce courante.
 *
 * Module PUR. Dans la même pièce, chacun garde sa place ; un nouveau venu est
 * posé, qui est parti est oublié. Dans une autre pièce (ou un autre lieu),
 * tout repart du plan : le personnage près de la sortie par laquelle il entre
 * (`entry`). La zone de chaque présent de la pièce devient alors la lecture de
 * sa distance au personnage (ADR 0077) ; une zone changée depuis par un effet
 * ou par le récit fait foi, et la personne est reposée dedans. Rien en combat :
 * le combat a son plan.
 */
export function refreshPositions(
  scene: SceneState,
  plan: SpacePlan,
  params: { pcId: string; entry: string | null; nearOf: (id: string) => string | null; seed: number },
): SceneState {
  if (scene.activeCombatId) return scene;
  const room = pieceCourante(scene);
  const same = scene.positions && scene.positions.locationId === scene.locationId && scene.positions.room === room;
  const zones = new Map<string, TriggerZone>([
    ...presentsIci(scene).map((p) => [p.entityId, p.zone] as const),
    ...esquissesIci(scene).map((s) => [s.id, s.zone] as const),
  ]);
  const ids = [...zones.keys()];
  // Dans la même pièce, une zone qui ne colle plus à la position a été changée par un effet ou par le récit
  // (« elle s'approche ») : elle fait foi, la personne est reposée dans cette zone. À l'entrée dans une
  // pièce, ce sont les positions qui font foi.
  const before = same ? scene.positions!.at : {};
  const pcBefore = before[params.pcId];
  const moved = new Set(
    ids.filter((id) => {
      const p = before[id];
      return p && pcBefore && zoneFromDistance(distance(p, pcBefore)) !== zones.get(id);
    }),
  );
  const keep = Object.fromEntries(Object.entries(before).filter(([id]) => !moved.has(id)));
  const at = placeActors(plan, {
    pcId: params.pcId,
    entry: params.entry,
    others: ids.map((id) => ({ id, near: moved.has(id) ? null : params.nearOf(id), ...(moved.has(id) ? { zone: zones.get(id) } : {}) })),
    seed: params.seed,
    keep: same ? keep : undefined,
  });
  const pc = at[params.pcId];
  const zoneOf = (id: string) => {
    const p = at[id];
    return pc && p ? zoneFromDistance(distance(pc, p)) : null;
  };
  const here = new Set(ids);
  return {
    ...scene,
    positions: { locationId: scene.locationId, room, at },
    present: scene.present.map((p) => {
      const zone = here.has(p.entityId) ? zoneOf(p.entityId) : null;
      return zone ? { ...p, zone } : p;
    }),
    sketches: scene.sketches.map((s) => {
      const zone = here.has(s.id) ? zoneOf(s.id) : null;
      return zone ? { ...s, zone } : s;
    }),
  };
}
