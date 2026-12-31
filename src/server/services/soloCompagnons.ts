import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { SceneState } from "@/src/core/rules/scene";
import { compagnonsPossibles } from "@/src/core/rules/releve";
import { listAttitudesTowardTarget } from "@/src/server/repos/psyche";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { getEntityRuntimeState } from "@/src/server/services/runtimeState";

type TypedClient = SupabaseClient<Database>;

/**
 * ADR 0130 (2b) — Les compagnons qui peuvent reprendre après la mort : lus
 * de la scène où le personnage est tombé, jamais d'une liste envoyée par le
 * client. Sert l'écran de fin (les boutons) et la relève (la vérification).
 *
 * Coût : les attitudes des présents envers le défunt (une requête), l'état
 * de chaque présent (une par présent, ils sont peu), leurs noms (une).
 */
export async function listerCompagnons(supabase: TypedClient, params: { campaignId: string; pjId: string; scene: SceneState | null }): Promise<{ id: string; nom: string }[]> {
  const presents = (params.scene?.present ?? []).map((p) => p.entityId).filter((id) => id !== params.pjId);
  if (presents.length === 0) return [];
  const [attitudes, etats] = await Promise.all([
    listAttitudesTowardTarget(supabase, { campaignId: params.campaignId, sourceEntityIds: presents, targetEntityId: params.pjId }),
    Promise.all(presents.map(async (id) => [id, await getEntityRuntimeState(supabase, id, params.campaignId)] as const)),
  ]);
  const ids = compagnonsPossibles({
    pjId: params.pjId,
    presents,
    morts: new Set(etats.filter(([, e]) => e.death_saves.fail >= 3).map(([id]) => id)),
    attitudes: new Map(attitudes.map((a) => [a.source_entity_id, (a.axes ?? {}) as Record<string, unknown>])),
    esprits: params.scene?.combatMinds?.esprits,
    membres: new Set((params.scene?.compagnies?.[params.pjId]?.membres ?? []).map((m) => m.entityId)),
  });
  if (ids.length === 0) return [];
  const noms = new Map((await listEntitiesByIds(supabase, ids)).map((e) => [e.id, e.name]));
  return ids.flatMap((id) => (noms.has(id) ? [{ id, nom: noms.get(id) as string }] : []));
}
