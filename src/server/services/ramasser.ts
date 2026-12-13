import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { auSolIci, retirerDuSol } from "@/src/core/rules/auSol";
import { getSceneState, putSceneState } from "@/src/server/repos/sceneStates";
import { setItemEquipped } from "@/src/server/services/inventoryActions";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-180 (esquisse C, choix de l'auteur) — « Ramasser » sur la ligne « Au sol, ici » : l'objet que le personnage
 * avait lâché revient dans ses mains (équipé) et quitte le sol de la scène. Seulement un objet à lui, posé là où il
 * se tient. Coût (docs/QUOTAS.md) : sur le bouton seulement ; la scène, l'inventaire lus, puis deux écritures.
 */
export async function ramasserDuSol(
  supabase: TypedClient,
  p: { campaignId: string; entityId: string; itemId: string; callerId: string },
): Promise<{ ok: true } | { ok: false; reason: "not_here" | "item_not_found" | "conflict" | "forbidden" | "not_found" }> {
  const scene = await getSceneState(supabase, p.campaignId);
  if (!scene || !auSolIci(scene, p.entityId).some((o) => o.itemId === p.itemId)) return { ok: false, reason: "not_here" };
  const r = await setItemEquipped(supabase, { entityId: p.entityId, itemId: p.itemId, equipped: true, actorUserId: p.callerId });
  if ("error" in r) {
    // Un objet qui n'est plus dans le sac (vendu, donné) n'est plus au sol non plus.
    if (r.error === "item_not_found") await putSceneState(supabase, { campaignId: p.campaignId, state: retirerDuSol(scene, p.entityId, p.itemId), updatedBy: p.callerId });
    return { ok: false, reason: r.error === "item_not_found" || r.error === "conflict" || r.error === "forbidden" || r.error === "not_found" ? r.error : "conflict" };
  }
  await putSceneState(supabase, { campaignId: p.campaignId, state: retirerDuSol(scene, p.entityId, p.itemId), updatedBy: p.callerId });
  return { ok: true };
}
