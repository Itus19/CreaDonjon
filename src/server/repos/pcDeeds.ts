import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { DeedGravity, DeedKind } from "@/src/core/reputation/natures";

type TypedClient = SupabaseClient<Database>;

/** V3.2-166 (ADR 0136) — Un haut fait du personnage joué, tel qu'en base. */
export interface PcDeedRow {
  id: string;
  kind: DeedKind;
  gravity: DeedGravity;
  placeEntityId: string | null;
  occurredHour: number;
  witnessIds: string[];
  anonymousWitnesses: number;
  victimEntityId: string | null;
  factionEntityId: string | null;
  named: boolean;
  isTrue: boolean;
  summary: string;
  origin: "engine" | "ai";
  sourceEventId: string | null;
}

export interface PcDeedInsert {
  campaignId: string;
  subjectEntityId: string;
  kind: DeedKind;
  gravity: DeedGravity;
  placeEntityId: string | null;
  occurredHour: number;
  witnessIds: string[];
  anonymousWitnesses: number;
  victimEntityId: string | null;
  factionEntityId: string | null;
  named: boolean;
  summary: string;
  origin: "engine" | "ai";
  sourceEventId: string | null;
  proposalId: string | null;
}

const COLUMNS = "id, kind, gravity, place_entity_id, occurred_hour, witness_ids, anonymous_witnesses, victim_entity_id, faction_entity_id, named, is_true, summary, origin, source_event_id";

type LigneDeHautFait = Pick<
  Database["public"]["Tables"]["pc_deeds"]["Row"],
  "id" | "kind" | "gravity" | "place_entity_id" | "occurred_hour" | "witness_ids" | "anonymous_witnesses" | "victim_entity_id" | "faction_entity_id" | "named" | "is_true" | "summary" | "origin" | "source_event_id"
>;

function ligneEnHautFait(r: LigneDeHautFait): PcDeedRow {
  return {
    id: r.id,
    kind: r.kind as DeedKind,
    gravity: r.gravity as DeedGravity,
    placeEntityId: r.place_entity_id,
    occurredHour: r.occurred_hour,
    witnessIds: r.witness_ids,
    anonymousWitnesses: r.anonymous_witnesses,
    victimEntityId: r.victim_entity_id,
    factionEntityId: r.faction_entity_id,
    named: r.named,
    isTrue: r.is_true,
    summary: r.summary,
    origin: r.origin as "engine" | "ai",
    sourceEventId: r.source_event_id,
  };
}

/** Ajoute des hauts faits déjà jugés. La RLS réserve la table au MJ. */
export async function insertPcDeeds(supabase: TypedClient, rows: readonly PcDeedInsert[]): Promise<string[]> {
  if (rows.length === 0) return [];
  const { data, error } = await supabase
    .from("pc_deeds")
    .insert(
      rows.map((r) => ({
        campaign_id: r.campaignId,
        subject_entity_id: r.subjectEntityId,
        kind: r.kind,
        gravity: r.gravity,
        place_entity_id: r.placeEntityId,
        occurred_hour: r.occurredHour,
        witness_ids: r.witnessIds,
        anonymous_witnesses: r.anonymousWitnesses,
        victim_entity_id: r.victimEntityId,
        faction_entity_id: r.factionEntityId,
        named: r.named,
        summary: r.summary,
        origin: r.origin,
        source_event_id: r.sourceEventId,
        proposal_id: r.proposalId,
      }))
    )
    .select("id");
  if (error) throw new Error(error.message);
  return data.map((d) => d.id);
}

/** Les hauts faits du personnage dans la partie, du plus ancien au plus récent (une partie solo en compte quelques dizaines). */
export async function listPcDeeds(supabase: TypedClient, params: { campaignId: string; subjectEntityId: string }): Promise<PcDeedRow[]> {
  const { data, error } = await supabase
    .from("pc_deeds")
    .select(COLUMNS)
    .eq("campaign_id", params.campaignId)
    .eq("subject_entity_id", params.subjectEntityId)
    .order("occurred_hour", { ascending: true });
  if (error) throw new Error(error.message);
  return data.map(ligneEnHautFait);
}

/** V4-220 — les hauts faits d'une partie depuis une heure de jeu : le pas annuel du monde lit ceux de l'année qui finit. */
export async function listPcDeedsSince(supabase: TypedClient, params: { campaignId: string; fromHour: number }): Promise<PcDeedRow[]> {
  const { data, error } = await supabase.from("pc_deeds").select(COLUMNS).eq("campaign_id", params.campaignId).gte("occurred_hour", params.fromHour).order("occurred_hour", { ascending: true });
  if (error) throw new Error(error.message);
  return data.map(ligneEnHautFait);
}

/** « Annuler ce tour » : les hauts faits nés de ces événements s'effacent. Rend leurs identifiants, pour que les rumeurs qu'ils ont fait naître s'oublient aussi (V3.2-167). */
export async function deletePcDeedsBySourceEvents(supabase: TypedClient, params: { campaignId: string; eventIds: readonly string[] }): Promise<string[]> {
  if (params.eventIds.length === 0) return [];
  const { data, error } = await supabase.from("pc_deeds").delete().eq("campaign_id", params.campaignId).in("source_event_id", [...params.eventIds]).select("id");
  if (error) throw new Error(error.message);
  return (data ?? []).map((d) => d.id);
}
