import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { SceneState } from "@/src/core/rules/scene";
import { aDesRetouches, DEFAULT_SPACE_PLAN_BLOCK_DATA, withEdit, zSpacePlanBlockData, type PlanEdit, type SpacePlanBlockData } from "@/src/core/worldgen/spacePlanEdits";
import { listBlocksByTypesForEntities } from "@/src/server/repos/blocks";
import { createBlockWithData, updateBlockContent } from "@/src/server/services/blocks";

type TypedClient = SupabaseClient<Database>;

/**
 * V3.2-124 — des retouches de plus dans le bloc « Plans des pièces » du lieu
 * (réservé au MJ : en solo, la personne qui joue), créé s'il n'existe pas.
 * Coût : le bloc relu, puis une écriture (ou sa création).
 */
export async function ajouterRetouchesAuPlan(
  supabase: TypedClient,
  p: { locationId: string; spaceKey: string; edits: readonly PlanEdit[]; callerId: string; changeSource: "user" | "ai"; /** V5-13 : la scène, qui dit si les pièces du lieu suivent son bâtiment. */ scene?: Pick<SceneState, "locationId" | "batiment"> },
): Promise<{ ok: true } | { ok: false; reason: "forbidden" | "conflict" }> {
  // V5-13 : la première retouche dit sous quel tirage elle est posée ; les suivantes le gardent.
  const auBatiment = p.scene?.batiment?.locationId === p.locationId;
  const ajoute = (data: SpacePlanBlockData) => p.edits.reduce((acc, e) => withEdit(acc, p.spaceKey, e), auBatiment && !aDesRetouches(data) ? { ...data, tirage: 2 as const } : data);
  const [bloc] = await listBlocksByTypesForEntities(supabase, [p.locationId], ["space_plan"]);
  if (bloc) {
    const lu = zSpacePlanBlockData.safeParse(bloc.data);
    if (!lu.success) return { ok: false, reason: "conflict" };
    const saved = await updateBlockContent(supabase, {
      id: bloc.id,
      expectedVersion: bloc.version,
      display: bloc.display,
      data: ajoute(lu.data),
      visibilityLevel: bloc.visibility_level,
      visibilityScopeId: bloc.visibility_scope_id,
      changedBy: p.callerId,
      changeSource: p.changeSource,
    });
    return saved.ok ? { ok: true } : { ok: false, reason: saved.reason === "forbidden" ? "forbidden" : "conflict" };
  }
  const created = await createBlockWithData(supabase, {
    entityId: p.locationId,
    blockType: "space_plan",
    label: "Plans des pièces",
    visibilityLevel: "gm",
    visibilityScopeId: null,
    createdBy: p.callerId,
    data: ajoute(DEFAULT_SPACE_PLAN_BLOCK_DATA),
  });
  return created.ok ? { ok: true } : { ok: false, reason: "conflict" };
}
