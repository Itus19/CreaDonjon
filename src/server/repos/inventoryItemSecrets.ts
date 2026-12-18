import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";

/**
 * V4-95 (« Compléter d'abord ») — la vraie identité d'un objet du sac pas
 * encore identifié, lisible et écrite par le MJ du monde seulement (RLS). Une
 * joueuse lit une liste vide : c'est la barrière, pas une erreur. Elle
 * l'apprend par `reveal_inventory_item`, qui dévoile la ligne dans le sac.
 */
type TypedClient = SupabaseClient<Database>;

export interface ItemSecretRow {
  item_id: string;
  secret: Json;
}

export async function listItemSecrets(supabase: TypedClient, entityId: string): Promise<ItemSecretRow[]> {
  const { data, error } = await supabase.from("inventory_item_secrets").select("item_id, secret").eq("entity_id", entityId);
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function upsertItemSecret(supabase: TypedClient, s: { entityId: string; itemId: string; secret: Json }): Promise<void> {
  const { error } = await supabase
    .from("inventory_item_secrets")
    .upsert({ entity_id: s.entityId, item_id: s.itemId, secret: s.secret, updated_at: new Date().toISOString() }, { onConflict: "entity_id,item_id" });
  if (error) throw new Error(error.message);
}

export async function deleteItemSecrets(supabase: TypedClient, entityId: string, itemIds: readonly string[]): Promise<void> {
  if (itemIds.length === 0) return;
  const { error } = await supabase.from("inventory_item_secrets").delete().eq("entity_id", entityId).in("item_id", [...itemIds]);
  if (error) throw new Error(error.message);
}

/** Dévoile la ligne dans le sac (une transaction) ; rend la ligne révélée, ou `null` sans secret. */
export async function revealInventoryItem(supabase: TypedClient, blockId: string, itemId: string): Promise<Json | null> {
  const { data, error } = await supabase.rpc("reveal_inventory_item", { p_block_id: blockId, p_item_id: itemId });
  if (error) throw new Error(error.message);
  return data ?? null;
}
