import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { SceneState } from "@/src/core/rules/scene";
import { esquissesIci, pieceCourante, presentsIci } from "@/src/core/rules/scenePresence";
import { refreshPositions } from "@/src/core/rules/scenePlacement";
import { approach, approachVerbAt, deLandmark, landmarkFor, readApproach } from "@/src/core/rules/scenePositions";
import { idDePiece, trouverPiece } from "@/src/core/rules/rooms";
import { zRoomsBlockData, type Room, type RoomExposure } from "@/src/core/schemas/blocks/rooms";
import { drawSpacePlan, type SpacePlan } from "@/src/core/worldgen/spacePlan";
import { applyPlanEdits, editsForSpace, MAIN_SPACE_KEY, zSpacePlanBlockData, type PlanEdit } from "@/src/core/worldgen/spacePlanEdits";
import { spaceTemplateFor, type SpaceKind } from "@/src/core/worldgen/spaceTemplates";
import type { OccupantPlaceType } from "@/src/core/worldgen/occupants";
import { deriveSeed } from "@/src/core/worldgen/seed";
import { APPROACH_VERBS_FR } from "@/src/i18n/fr";
import { listBlocksByTypesForEntities } from "@/src/server/repos/blocks";
import { listEntitiesByIds } from "@/src/server/repos/entities";

type TypedClient = SupabaseClient<Database>;

/**
 * V3.2-125 (ADR 0132) — le plan de la pièce où se trouve le personnage, et les
 * positions de la scène dans ce plan.
 *
 * Le plan se tire à chaque tour (une fonction pure, quelques millisecondes) et
 * n'est jamais stocké : seules ses retouches le sont (bloc `space_plan`,
 * V3.2-124). Le moteur lit les blocs « Pièces » du lieu tels quels, secrets
 * compris : le plan n'est jamais envoyé au client ici, il ne sert qu'à poser
 * les positions et à mesurer un déplacement.
 *
 * Coût (`docs/QUOTAS.md`) : une lecture de blocs par tour hors combat, et une
 * lecture des noms des présents seulement quand la phrase contient un verbe de
 * déplacement.
 */

/** Le gabarit de l'espace principal d'après le genre du lieu, quand la vie du lieu le connaît. */
const MAIN_KIND_BY_PLACE: Record<OccupantPlaceType, SpaceKind> = {
  inn: "salle-commune",
  tavern: "salle-commune",
  temple: "nef",
  market: "place",
  barracks: "salle-commune",
  workshop: "atelier",
  hermitage: "piece",
};

/** Une pièce pas encore entrée dans le wiki (une esquisse) n'a pas d'identifiant : on le dérive de son nom. */
function roomKeyOf(name: string, rooms: readonly Room[]): string {
  return trouverPiece(name, rooms)?.id ?? idDePiece(name, []);
}

export async function planDeLaPiece(
  supabase: TypedClient,
  scene: SceneState,
): Promise<{ plan: SpacePlan; ignored: PlanEdit[]; rooms: Room[] } | null> {
  const blocks = await listBlocksByTypesForEntities(supabase, [scene.locationId], ["rooms", "space_plan"]);
  const roomBlocks = blocks.filter((b) => b.block_type === "rooms").sort((a, b) => a.display_order - b.display_order);
  const rooms: Room[] = [];
  let mainExposure: RoomExposure | undefined;
  for (const b of roomBlocks) {
    const lu = zRoomsBlockData.safeParse(b.data);
    if (!lu.success) {
      console.warn(`Bloc « Pièces » illisible sur ${scene.locationId}, ignoré pour le plan`);
      continue;
    }
    rooms.push(...lu.data.rooms);
    mainExposure ??= lu.data.main_exposure;
  }
  const name = pieceCourante(scene);
  const room = name ? trouverPiece(name, rooms) : null;
  const spaceKey = name ? roomKeyOf(name, rooms) : MAIN_SPACE_KEY;
  const life = scene.life && scene.life.locationId === scene.locationId ? scene.life : null;
  const template = name
    ? spaceTemplateFor({ name, exposure: room?.exposure })
    : spaceTemplateFor({ name: "", kind: life ? MAIN_KIND_BY_PLACE[life.placeType] : undefined, exposure: mainExposure });
  const exits = name ? [{ to: MAIN_SPACE_KEY }] : [{ to: "dehors" }, ...rooms.slice(0, 8).map((r) => ({ to: r.id }))];
  const drawn = drawSpacePlan({
    template,
    roomId: spaceKey,
    exits,
    wealth: life?.settlement.wealth ?? "correcte",
    seed: deriveSeed(life?.settlement.seed ?? 0, scene.locationId),
    features: room?.features,
  });
  if (drawn.unplaced.length > 0) console.warn(`Plan de ${scene.locationId}/${spaceKey} : sans place pour ${drawn.unplaced.join(", ")}`);
  const planBlock = blocks.find((b) => b.block_type === "space_plan");
  const edits = planBlock ? zSpacePlanBlockData.safeParse(planBlock.data) : null;
  if (edits && !edits.success) console.warn(`Bloc « Plans des pièces » illisible sur ${scene.locationId}, retouches ignorées`);
  const { plan, ignored } = applyPlanEdits(drawn, edits?.success ? editsForSpace(edits.data, spaceKey) : []);
  if (ignored.length > 0) console.warn(`Plan de ${scene.locationId}/${spaceKey} : ${ignored.length} retouche(s) sans effet`);
  return { plan, ignored, rooms };
}

/**
 * Tient les positions à jour avant que la scène du tour soit écrite, et joue
 * un déplacement écrit par le joueur (« je m'approche du comptoir »). Rend la
 * phrase du déplacement pour la narration. Rien en combat.
 */
export async function placerDansLePlan(
  supabase: TypedClient,
  scene: SceneState,
  params: { pcId: string; text: string },
): Promise<{ scene: SceneState; faits: string[] }> {
  if (scene.activeCombatId) return { scene, faits: [] };
  const lu = await planDeLaPiece(supabase, scene);
  if (!lu) return { scene, faits: [] };
  const { plan, rooms } = lu;

  const prev = scene.positions;
  const entry = prev && prev.locationId === scene.locationId ? (prev.room === null ? MAIN_SPACE_KEY : roomKeyOf(prev.room, rooms)) : "dehors";
  const life = scene.life && scene.life.locationId === scene.locationId ? scene.life : null;
  const archetypes = new Map((life?.workers ?? []).map((w) => [w.entityId, w.archetype ?? null]));
  let next = refreshPositions(scene, plan, {
    pcId: params.pcId,
    entry,
    nearOf: (id) => landmarkFor(archetypes.get(id), plan),
    seed: deriveSeed(life?.settlement.seed ?? 0, scene.locationId, "positions"),
  });

  // Un déplacement écrit : seulement si la phrase en a le verbe, pour ne lire les noms qu'à ce moment-là.
  if (approachVerbAt(params.text, APPROACH_VERBS_FR) === -1 || !next.positions) return { scene: next, faits: [] };
  const landmarks = [...new Set(plan.furniture.map((f) => f.landmark))];
  const presentIds = presentsIci(next).map((p) => p.entityId);
  const names = presentIds.length > 0 ? await listEntitiesByIds(supabase, presentIds) : [];
  const people = [
    ...names.map((e) => ({ id: e.id, name: e.name })),
    ...esquissesIci(next).map((s) => ({ id: s.id, name: s.name })),
  ];
  const target = readApproach(params.text, APPROACH_VERBS_FR, landmarks, people);
  if (!target) return { scene: next, faits: [] };
  const moved = approach(plan, next.positions.at, params.pcId, target);
  if (!moved) return { scene: next, faits: [] };
  next = refreshPositions({ ...next, positions: { ...next.positions, at: { ...next.positions.at, [params.pcId]: moved.point } } }, plan, {
    pcId: params.pcId,
    entry,
    nearOf: () => null,
    seed: 0,
  });
  const vers = "landmark" in target ? target.landmark : (people.find((p) => p.id === target.person)?.name ?? "");
  return { scene: next, faits: [`Le personnage se déplace près ${deLandmark(vers)} (${String(moved.metres).replace(".", ",")} m).`] };
}
