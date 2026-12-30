import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { DetailLevel } from "@/src/core/rules/discovery";

type TypedClient = SupabaseClient<Database>;

/**
 * V3-C4 — `entity_discoveries` (SCHEMA.md §13). `user_id` distingue « ce
 * joueur l'a découvert » de `null` (« toute la table le sait » — un usage de
 * campagne, hors périmètre du solo). Le solo écrit toujours pour SON
 * joueur : jamais `null` ici.
 *
 * L'index unique porte sur `(campaign_id, entity_id, coalesce(user_id, ...))`
 * — une expression, pas une liste de colonnes — donc un simple upsert
 * `onConflict` ne le cible pas proprement : ce dépôt lit d'abord la ligne,
 * puis choisit insert ou update, plutôt que de dépendre d'une contrainte
 * que Supabase ne sait pas nommer ici.
 */

export interface EntityDiscoveryRow {
  id: string;
  campaignId: string;
  entityId: string;
  userId: string | null;
  detailLevel: DetailLevel;
  sourceEventId: string | null;
}

function toRow(r: {
  id: string;
  campaign_id: string;
  entity_id: string;
  user_id: string | null;
  detail_level: string;
  source_event_id: string | null;
}): EntityDiscoveryRow {
  return {
    id: r.id,
    campaignId: r.campaign_id,
    entityId: r.entity_id,
    userId: r.user_id,
    detailLevel: r.detail_level as DetailLevel,
    sourceEventId: r.source_event_id,
  };
}

/** Les découvertes de CE joueur pour cette campagne — pour filtrer une colonne wiki, jamais fiche par fiche. */
export async function listDiscoveriesForUser(supabase: TypedClient, campaignId: string, userId: string): Promise<Map<string, DetailLevel>> {
  const { data, error } = await supabase
    .from("entity_discoveries")
    .select("entity_id, detail_level")
    .eq("campaign_id", campaignId)
    .eq("user_id", userId);
  if (error) throw new Error(error.message);
  return new Map(data.map((row) => [row.entity_id, row.detail_level as DetailLevel]));
}

/** V4-322 — Les personnes que ce joueur a rencontrées (jamais seulement « mentionnées ») depuis un instant réel, sous le nom que porte leur fiche. */
export async function listRencontresDepuis(supabase: TypedClient, p: { campaignId: string; userId: string; depuis: string }): Promise<{ id: string; nom: string; decouverteLe: string }[]> {
  const { data, error } = await supabase
    .from("entity_discoveries")
    .select("entity_id, discovered_at, entities!inner(name, entity_kind)")
    .eq("campaign_id", p.campaignId)
    .eq("user_id", p.userId)
    .in("detail_level", ["known", "detailed"])
    .eq("entities.entity_kind", "character")
    .gte("discovered_at", p.depuis)
    .order("discovered_at", { ascending: true });
  if (error) throw new Error(error.message);
  return data.map((r) => ({ id: r.entity_id, nom: r.entities.name, decouverteLe: r.discovered_at }));
}

export async function getDiscovery(supabase: TypedClient, params: { campaignId: string; entityId: string; userId: string }): Promise<EntityDiscoveryRow | null> {
  const { data, error } = await supabase
    .from("entity_discoveries")
    .select("id, campaign_id, entity_id, user_id, detail_level, source_event_id")
    .eq("campaign_id", params.campaignId)
    .eq("entity_id", params.entityId)
    .eq("user_id", params.userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? toRow(data) : null;
}

export async function upsertDiscovery(
  supabase: TypedClient,
  params: { id?: string; campaignId: string; entityId: string; userId: string; detailLevel: DetailLevel; sourceEventId: string | null }
): Promise<void> {
  if (params.id) {
    const { error } = await supabase
      .from("entity_discoveries")
      .update({ detail_level: params.detailLevel, source_event_id: params.sourceEventId })
      .eq("id", params.id);
    if (error) throw new Error(error.message);
    return;
  }
  const { error } = await supabase.from("entity_discoveries").insert({
    campaign_id: params.campaignId,
    entity_id: params.entityId,
    user_id: params.userId,
    detail_level: params.detailLevel,
    source_event_id: params.sourceEventId,
  });
  if (error) throw new Error(error.message);
}

/** V3-F2 — les découvertes qu'un tour a posées (`source_event_id` parmi ses événements) se retirent avec lui. Rend le nombre retiré. */
export async function deleteDiscoveriesBySourceEvents(supabase: TypedClient, params: { campaignId: string; eventIds: readonly string[] }): Promise<number> {
  if (params.eventIds.length === 0) return 0;
  const { data, error } = await supabase.from("entity_discoveries").delete().eq("campaign_id", params.campaignId).in("source_event_id", [...params.eventIds]).select("id");
  if (error) throw new Error(error.message);
  return (data ?? []).length;
}

/** ADR 0130 — la relève : un nouveau personnage ne sait rien de ce que le défunt avait découvert. Rend le nombre de lignes retirées. */
export async function deleteDiscoveriesForUser(supabase: TypedClient, params: { campaignId: string; userId: string }): Promise<number> {
  const { data, error } = await supabase.from("entity_discoveries").delete().eq("campaign_id", params.campaignId).eq("user_id", params.userId).select("id");
  if (error) throw new Error(error.message);
  return (data ?? []).length;
}
