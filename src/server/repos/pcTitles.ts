import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";

type TypedClient = SupabaseClient<Database>;

/** V3.2-170 (ADR 0136) — Le surnom qu'une ville donne au personnage joué. Secret du MJ (RLS). */
export interface PcTitleRow {
  id: string;
  cityEntityId: string;
  title: string;
  deedId: string;
}

/** Les surnoms du personnage dans la partie, ville par ville. Une lecture ; vide pour qui n'est pas MJ. */
export async function listPcTitles(supabase: TypedClient, params: { campaignId: string; subjectEntityId: string }): Promise<PcTitleRow[]> {
  const { data, error } = await supabase.from("pc_titles").select("id, city_entity_id, title, deed_id").eq("campaign_id", params.campaignId).eq("subject_entity_id", params.subjectEntityId);
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => ({ id: r.id, cityEntityId: r.city_entity_id, title: r.title, deedId: r.deed_id }));
}

export async function insertPcTitle(
  supabase: TypedClient,
  row: { campaignId: string; subjectEntityId: string; cityEntityId: string; title: string; deedId: string; sourceEventId: string | null; proposalId: string | null }
): Promise<string> {
  const { data, error } = await supabase
    .from("pc_titles")
    .insert({
      campaign_id: row.campaignId,
      subject_entity_id: row.subjectEntityId,
      city_entity_id: row.cityEntityId,
      title: row.title,
      deed_id: row.deedId,
      source_event_id: row.sourceEventId,
      proposal_id: row.proposalId,
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return data.id;
}

/** « Annuler ce tour » : les surnoms donnés pendant ces événements s'effacent. Rend le nombre de lignes retirées. */
export async function deletePcTitlesBySourceEvents(supabase: TypedClient, params: { campaignId: string; eventIds: readonly string[] }): Promise<number> {
  if (params.eventIds.length === 0) return 0;
  const { data, error } = await supabase.from("pc_titles").delete().eq("campaign_id", params.campaignId).in("source_event_id", [...params.eventIds]).select("id");
  if (error) throw new Error(error.message);
  return (data ?? []).length;
}
