import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";

/**
 * V4-94 (choix A) — le vrai état des afflictions prises « à son insu »,
 * lisible par qui mène la partie seulement (RLS). Une joueuse lit une liste
 * vide : ce n'est pas une erreur, c'est la barrière.
 */
type TypedClient = SupabaseClient<Database>;

export interface AfflictionSecretRow {
  effect_id: string;
  label: string;
  affliction: Json;
}

export async function listAfflictionSecrets(supabase: TypedClient, effectIds: readonly string[]): Promise<AfflictionSecretRow[]> {
  if (effectIds.length === 0) return [];
  const { data, error } = await supabase.from("affliction_secrets").select("effect_id, label, affliction").in("effect_id", [...effectIds]);
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function upsertAfflictionSecret(supabase: TypedClient, s: { effectId: string; campaignId: string; label: string; affliction: Json }): Promise<void> {
  const { error } = await supabase
    .from("affliction_secrets")
    .upsert({ effect_id: s.effectId, campaign_id: s.campaignId, label: s.label, affliction: s.affliction, updated_at: new Date().toISOString() }, { onConflict: "effect_id" });
  if (error) throw new Error(error.message);
}
