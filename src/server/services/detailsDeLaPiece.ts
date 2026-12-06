import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { jugerDetailDeLaPiece, planPourLeRecit, type PlanDuRecit } from "@/src/core/ai/planDuRecit";
import type { Point } from "@/src/core/rules/geometry";
import type { Room } from "@/src/core/schemas/blocks/rooms";
import type { SceneState } from "@/src/core/rules/scene";
import { MAIN_SPACE_KEY, withEdit, zSpacePlanBlockData, DEFAULT_SPACE_PLAN_BLOCK_DATA } from "@/src/core/worldgen/spacePlanEdits";
import { listBlocksByTypesForEntities } from "@/src/server/repos/blocks";
import { insertAiProposal } from "@/src/server/repos/aiProposals";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { createBlockWithData, updateBlockContent } from "@/src/server/services/blocks";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { planDeLaPiece, positionDuPj, type PlanDuLieu } from "@/src/server/services/scenePlan";

type TypedClient = SupabaseClient<Database>;

/**
 * V3.2-128 (ADR 0132, ADR 0104 §2) — le récit et le plan de la pièce.
 *
 * `planDuRecitPour` dit au modèle ce que l'espace contient (repères, sorties,
 * place des présents), sans lecture : le plan est tiré des blocs que le
 * contexte du tour a déjà lus. `appliquerDetailDeLaPiece` juge le détail que
 * la narration signale (`room_feature`) : une sortie absente ou un passage
 * dérobé est refusé (une ligne `ai_proposals` `rejected`) ; un petit objet
 * absent est posé dans le bloc « Plans des pièces » (règle 9 : une ligne
 * `update_block` appliquée d'office, ADR 0114).
 */

/** Le nom d'une sortie tel que le personnage le connaît : l'extérieur, la salle principale, ou une pièce visible du wiki. */
function nommeur(roomsVues: readonly Room[]): (to: string) => string | null {
  return (to) => {
    if (to === "dehors") return "l'extérieur";
    if (to === MAIN_SPACE_KEY) return "la salle principale";
    return roomsVues.find((r) => r.id === to)?.name ?? null;
  };
}

/** Les places de la pièce, si elles sont à jour (même lieu, même pièce) et hors combat : en combat, elles vivent dans les lignes du combat. */
function placesAJour(scene: SceneState, pcId: string): Readonly<Record<string, Point>> {
  if (scene.activeCombatId || !positionDuPj(scene, pcId)) return {};
  return scene.positions?.at ?? {};
}

/**
 * Le plan pour le récit. `roomsVues` : les pièces que le joueur voit (déjà
 * filtrées, règle 5), seules à nommer une sortie. `people` : les présents
 * nommés comme le joueur les connaît.
 */
export function planDuRecitPour(
  lu: PlanDuLieu,
  scene: SceneState,
  params: {
    pcId: string;
    roomsVues: readonly Room[];
    people: readonly { id: string; name: string }[];
    /** V3.2-163 — dans la rue, les sorties se nomment d'après le tronçon (`rueDuRecit`). */
    nomDeSortie?: (to: string) => string | null;
  },
): PlanDuRecit {
  return planPourLeRecit({ plan: lu.plan, at: placesAJour(scene, params.pcId), pcId: params.pcId, people: params.people, nomDeSortie: params.nomDeSortie ?? nommeur(params.roomsVues) });
}

export type DetailOutcome = { ok: true; verdict: "present" | "pose" } | { ok: false; reason: "refused" | "no_scene" | "forbidden" | "conflict" };

/**
 * Coût : la scène et les blocs du lieu ; puis, pour un objet posé, le bloc
 * « Plans des pièces » relu et une écriture (ou sa création) ; une ligne
 * `ai_proposals` pour un refus ou une pose. Rien pour un détail déjà là.
 */
export async function appliquerDetailDeLaPiece(
  supabase: TypedClient,
  params: { worldId: string; campaignId: string; sessionEventId: string; pcId: string; callerId: string; detail: { kind: "exit" | "object"; name: string }; roomsVues: readonly Room[] },
): Promise<DetailOutcome> {
  const scene = await getSceneState(supabase, params.campaignId);
  if (!scene) return { ok: false, reason: "no_scene" };
  const lu = await planDeLaPiece(supabase, scene);
  if (!lu) return { ok: false, reason: "no_scene" };
  const nom = nommeur(params.roomsVues);
  const verdict = jugerDetailDeLaPiece({
    plan: lu.plan,
    at: placesAJour(scene, params.pcId),
    pcId: params.pcId,
    detail: params.detail,
    sorties: lu.plan.exits.map((e) => ({ side: e.side, dest: nom(e.to) })),
    // Toutes les pièces du lieu, même celles que le joueur ne voit pas : une sortie vers l'une d'elles doit exister au plan.
    autresPieces: [...lu.rooms.map((r) => r.name), "la cave", "le grenier", "la rue", "la cour"],
  });
  if (verdict.verdict === "present") return { ok: true, verdict: "present" };
  if (verdict.verdict === "refuse") {
    await insertAiProposal(supabase, {
      worldId: params.worldId,
      campaignId: params.campaignId,
      sessionEventId: params.sessionEventId,
      kind: "update_block",
      targetEntityId: scene.locationId,
      payload: { room_feature: params.detail, space: lu.spaceKey } as unknown as Json,
      status: "rejected",
      validationErrors: { raison: verdict.raison } as Json,
    });
    return { ok: false, reason: "refused" };
  }

  // Le bloc est réservé au MJ du monde : en solo, la personne qui joue.
  if (!(await isWorldAdmin(supabase, { worldId: params.worldId, userId: params.callerId }))) return { ok: false, reason: "forbidden" };
  const [bloc] = await listBlocksByTypesForEntities(supabase, [scene.locationId], ["space_plan"]);
  if (bloc) {
    const lu2 = zSpacePlanBlockData.safeParse(bloc.data);
    if (!lu2.success) return { ok: false, reason: "conflict" };
    const saved = await updateBlockContent(supabase, {
      id: bloc.id,
      expectedVersion: bloc.version,
      display: bloc.display,
      data: withEdit(lu2.data, lu.spaceKey, verdict.edit),
      visibilityLevel: bloc.visibility_level,
      visibilityScopeId: bloc.visibility_scope_id,
      changedBy: params.callerId,
      changeSource: "ai",
    });
    if (!saved.ok) return { ok: false, reason: saved.reason === "forbidden" ? "forbidden" : "conflict" };
  } else {
    const created = await createBlockWithData(supabase, {
      entityId: scene.locationId,
      blockType: "space_plan",
      label: "Plans des pièces",
      visibilityLevel: "gm",
      visibilityScopeId: null,
      createdBy: params.callerId,
      data: withEdit(DEFAULT_SPACE_PLAN_BLOCK_DATA, lu.spaceKey, verdict.edit),
    });
    if (!created.ok) return { ok: false, reason: "conflict" };
  }
  await insertAiProposal(supabase, {
    worldId: params.worldId,
    campaignId: params.campaignId,
    sessionEventId: params.sessionEventId,
    kind: "update_block",
    targetEntityId: scene.locationId,
    payload: { room_feature: params.detail, space: lu.spaceKey, edit: verdict.edit } as unknown as Json,
    status: "applied",
    autoApplied: true,
    appliedAt: new Date().toISOString(),
  });
  return { ok: true, verdict: "pose" };
}
