import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { AgendaKind, LigneAgenda } from "@/src/core/worldgen/agenda";

type TypedClient = SupabaseClient<Database>;

/** Ce que la scène garde d'une partie : au plus ce nombre de lignes, les plus proches d'abord. */
const LECTURE_MAX = 60;

export interface LigneAgendaRow extends LigneAgenda {
  id: string;
  source: "ai" | "gm" | "event";
}

function toLigne(r: Database["public"]["Tables"]["life_agenda"]["Row"]): LigneAgendaRow {
  return {
    id: r.id,
    who: r.who_entity_id ? { entityId: r.who_entity_id } : { seed: Number(r.who_seed) },
    kind: r.kind as AgendaKind,
    placeId: r.place_entity_id,
    startsAt: r.starts_at,
    endsAt: r.ends_at,
    reason: r.reason,
    source: r.source as LigneAgendaRow["source"],
  };
}

/**
 * V3.2-32 — L'agenda encore valable d'une partie (fin à venir, ou état sans
 * fin). Une requête, au changement de lieu. La RLS réserve la table au MJ :
 * pour quiconque d'autre, elle rend une liste vide.
 */
export async function listActiveAgenda(supabase: TypedClient, params: { campaignId: string; now: number }): Promise<LigneAgendaRow[]> {
  const { data, error } = await supabase
    .from("life_agenda")
    .select("*")
    .eq("campaign_id", params.campaignId)
    .or(`ends_at.is.null,ends_at.gt.${params.now}`)
    .order("starts_at", { ascending: true })
    .limit(LECTURE_MAX);
  if (error) throw new Error(error.message);
  return data.map(toLigne);
}

/** Inscrit une ligne déjà validée par le moteur (`src/core/worldgen/agenda.ts`). */
export async function insertAgenda(
  supabase: TypedClient,
  params: { campaignId: string; ligne: LigneAgenda; source: LigneAgendaRow["source"]; proposalId: string | null }
): Promise<LigneAgendaRow> {
  const l = params.ligne;
  const { data, error } = await supabase
    .from("life_agenda")
    .insert({
      campaign_id: params.campaignId,
      who_entity_id: "entityId" in l.who ? l.who.entityId : null,
      who_seed: "seed" in l.who ? l.who.seed : null,
      kind: l.kind,
      place_entity_id: l.placeId,
      starts_at: l.startsAt,
      ends_at: l.endsAt,
      reason: l.reason,
      source: params.source,
      proposal_id: params.proposalId,
    })
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return toLigne(data);
}

/** Une exception passée s'efface (§5.1). Rend le nombre de lignes retirées. */
export async function deletePastAgenda(supabase: TypedClient, params: { campaignId: string; now: number }): Promise<number> {
  const { data, error } = await supabase.from("life_agenda").delete().eq("campaign_id", params.campaignId).lte("ends_at", params.now).select("id");
  if (error) throw new Error(error.message);
  return data.length;
}

/** Retire une ligne (saisie du MJ). */
export async function deleteAgenda(supabase: TypedClient, params: { campaignId: string; id: string }): Promise<boolean> {
  const { data, error } = await supabase.from("life_agenda").delete().eq("campaign_id", params.campaignId).eq("id", params.id).select("id");
  if (error) throw new Error(error.message);
  return data.length > 0;
}

/** « Annuler ce tour » (V3-F2) : le rendez-vous qu'une proposition du tour avait inscrit s'efface. */
export async function deleteAgendaByProposal(supabase: TypedClient, params: { campaignId: string; proposalId: string }): Promise<number> {
  const { data, error } = await supabase.from("life_agenda").delete().eq("campaign_id", params.campaignId).eq("proposal_id", params.proposalId).select("id");
  if (error) throw new Error(error.message);
  return data.length;
}
