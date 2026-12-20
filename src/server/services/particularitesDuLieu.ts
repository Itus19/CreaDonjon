import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { createBlockWithData, updateBlockContent } from "@/src/server/services/blocks";
import { type PlaceTraitsBlockData } from "@/src/core/schemas/blocks/placeTraits";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-196 (esquisse 4 A) — les pastilles « Autre plan » et « Cercle de
 * téléportation » de l'en-tête d'une page de lieu. Elles écrivent le bloc
 * `place_traits` de la page : le crée la première fois, le met à jour
 * ensuite. Le droit d'écrire est celui de la page (`createBlock` et
 * `updateBlockContent` passent par `canUserEditEntityById`).
 * Coût : une lecture, puis une ou deux écritures, à chaque clic.
 */
export async function poserParticularites(
  supabase: TypedClient,
  p: { entityId: string; userId: string; traits: Omit<PlaceTraitsBlockData, "__v"> }
): Promise<{ ok: true; traits: PlaceTraitsBlockData } | { ok: false; reason: "forbidden" | "conflict" | "not_found" }> {
  const data: PlaceTraitsBlockData = { __v: 1, other_plane: p.traits.other_plane, teleport_circle: p.traits.teleport_circle };
  const [bloc] = await listBlocksByTypeForEntities(supabase, [p.entityId], "place_traits");
  if (!bloc) {
    const cree = await createBlockWithData(supabase, { entityId: p.entityId, blockType: "place_traits", label: "Particularités du lieu", visibilityLevel: "public", visibilityScopeId: null, createdBy: p.userId, data });
    return cree.ok ? { ok: true, traits: data } : { ok: false, reason: "forbidden" };
  }
  const ecrit = await updateBlockContent(supabase, {
    id: bloc.id,
    expectedVersion: bloc.version,
    display: bloc.display,
    data,
    visibilityLevel: bloc.visibility_level,
    visibilityScopeId: bloc.visibility_scope_id,
    changedBy: p.userId,
  });
  return ecrit.ok ? { ok: true, traits: data } : { ok: false, reason: ecrit.reason };
}
