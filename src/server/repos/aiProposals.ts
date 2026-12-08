import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";

type TypedClient = SupabaseClient<Database>;

/** SCHEMA.md §16.2 — l'IA n'ecrit jamais directement en base, toute mutation passe par cette table. */
export type AiProposalKind =
  | "create_entity"
  | "update_entity"
  | "create_block"
  | "update_block"
  | "create_relation"
  | "set_discovery"
  | "update_mechanical"
  /** V3.2-32 — un rendez-vous proposé par la narration (migration `20261129170000_agenda_de_la_vie`). */
  | "set_agenda"
  /** V3.2-15 — une façade proposée par la narration (migration `20261205120000_facade_proposee`). */
  | "set_attitude"
  /** V3.2-166 — un haut fait proposé par la narration (migration `20261207100000_hauts_faits`). */
  | "set_deed"
  | "set_title"
  /** V3.2-270 — les briques jouables d'une règle, proposées depuis son texte (migration `20261208150000_briques_proposees`). */
  | "set_rule_blocks";
/** V3-F2 : `reverted`, une proposition défaite par l'annulation d'un tour du solo (sa ligne reste). */
export type AiProposalStatus = "pending" | "applied" | "rejected" | "failed" | "reverted";

export interface AiProposalRow {
  id: string;
  worldId: string;
  campaignId: string | null;
  sessionEventId: string | null;
  kind: AiProposalKind;
  targetEntityId: string | null;
  payload: Json;
  status: AiProposalStatus;
  validationErrors: Json | null;
  autoApplied: boolean;
  reviewedBy: string | null;
  appliedAt: string | null;
  createdAt: string;
}

const COLUMNS =
  "id, world_id, campaign_id, session_event_id, kind, target_entity_id, payload, status, validation_errors, auto_applied, reviewed_by, applied_at, created_at";

interface AiProposalRawRow {
  id: string;
  world_id: string;
  campaign_id: string | null;
  session_event_id: string | null;
  kind: string;
  target_entity_id: string | null;
  payload: Json;
  status: string;
  validation_errors: Json | null;
  auto_applied: boolean;
  reviewed_by: string | null;
  applied_at: string | null;
  created_at: string;
}

function toRow(r: AiProposalRawRow): AiProposalRow {
  return {
    id: r.id,
    worldId: r.world_id,
    campaignId: r.campaign_id,
    sessionEventId: r.session_event_id,
    kind: r.kind as AiProposalKind,
    targetEntityId: r.target_entity_id,
    payload: r.payload,
    status: r.status as AiProposalStatus,
    validationErrors: r.validation_errors,
    autoApplied: r.auto_applied,
    reviewedBy: r.reviewed_by,
    appliedAt: r.applied_at,
    createdAt: r.created_at,
  };
}

export async function insertAiProposal(
  supabase: TypedClient,
  params: {
    /** V3.2-27 : un identifiant choisi d'avance, quand le segment ajouté au wiki porte le même (ADR 0114). */
    id?: string;
    worldId: string;
    campaignId: string | null;
    /** V3-C3 — le `session_event` qui a fait naître cette proposition, condition de « annuler ce tour » (V3-F2, pas encore fait) : sans lui, une mutation `auto_applied` ne serait pas retrouvable par son tour. */
    sessionEventId?: string | null;
    kind: AiProposalKind;
    targetEntityId: string | null;
    payload: Json;
    status: AiProposalStatus;
    validationErrors?: Json | null;
    /** V3-C3 — vrai pour une mutation décidée par le CODE (générateur, ancrage), jamais par le modèle : `false` par défaut, comme la colonne (SCHEMA.md §16.2). */
    autoApplied?: boolean;
    reviewedBy?: string | null;
    appliedAt?: string | null;
  }
): Promise<AiProposalRow> {
  const { data, error } = await supabase
    .from("ai_proposals")
    .insert({
      ...(params.id ? { id: params.id } : {}),
      world_id: params.worldId,
      campaign_id: params.campaignId,
      session_event_id: params.sessionEventId ?? null,
      kind: params.kind,
      target_entity_id: params.targetEntityId,
      payload: params.payload,
      status: params.status,
      validation_errors: params.validationErrors ?? null,
      auto_applied: params.autoApplied ?? false,
      reviewed_by: params.reviewedBy ?? null,
      applied_at: params.appliedAt ?? null,
    })
    .select(COLUMNS)
    .single();
  if (error) throw new Error(error.message);
  return toRow(data);
}

export async function getAiProposalById(supabase: TypedClient, id: string): Promise<AiProposalRow | null> {
  const { data, error } = await supabase.from("ai_proposals").select(COLUMNS).eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? toRow(data) : null;
}

/** File de relecture (V1-F3) : propositions en attente pour l'entite ouverte, plus recentes en premier. */
export async function listPendingAiProposalsForEntity(supabase: TypedClient, entityId: string): Promise<AiProposalRow[]> {
  const { data, error } = await supabase
    .from("ai_proposals")
    .select(COLUMNS)
    .eq("target_entity_id", entityId)
    .eq("status", "pending")
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map(toRow);
}

/**
 * V3-C5 — Le tiroir de conséquences. Les propositions en attente
 * s'accumulent tant qu'on ne les relit pas (docs/BACKLOG_V3.md) : toute la
 * campagne, jamais bornée à une séance.
 */
export async function listPendingAiProposalsForCampaign(supabase: TypedClient, campaignId: string): Promise<AiProposalRow[]> {
  const { data, error } = await supabase
    .from("ai_proposals")
    .select(COLUMNS)
    .eq("campaign_id", campaignId)
    .eq("status", "pending")
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map(toRow);
}

/**
 * V3-C5 — Ce qui a déjà été écrit dans le monde PENDANT cette séance
 * (`sessionEventIds`, résolus par l'appelant) — auto-appliqué par le moteur
 * ou accepté à la main, les deux comptent pour le récapitulatif de fin de
 * séance. Vide sans events, jamais une clause `IN ()` invalide.
 */
export async function listAppliedAiProposalsBySessionEventIds(supabase: TypedClient, sessionEventIds: string[]): Promise<AiProposalRow[]> {
  if (sessionEventIds.length === 0) return [];
  const { data, error } = await supabase
    .from("ai_proposals")
    .select(COLUMNS)
    .in("session_event_id", sessionEventIds)
    .eq("status", "applied")
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map(toRow);
}

/** V3-F2 — toutes les propositions nées des événements d'un tour (tous statuts), pour l'annuler. */
export async function listAiProposalsBySessionEventIds(supabase: TypedClient, sessionEventIds: readonly string[]): Promise<AiProposalRow[]> {
  if (sessionEventIds.length === 0) return [];
  const { data, error } = await supabase.from("ai_proposals").select(COLUMNS).in("session_event_id", [...sessionEventIds]);
  if (error) throw new Error(error.message);
  return (data ?? []).map(toRow);
}

export async function updateAiProposalStatus(
  supabase: TypedClient,
  params: { id: string; status: AiProposalStatus; reviewedBy: string; appliedAt?: string | null }
): Promise<AiProposalRow | null> {
  const { data, error } = await supabase
    .from("ai_proposals")
    .update({ status: params.status, reviewed_by: params.reviewedBy, applied_at: params.appliedAt ?? null })
    .eq("id", params.id)
    .select(COLUMNS)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? toRow(data) : null;
}

/** V3.2-27 — le texte d'une note du monde corrigée après coup : la proposition garde ce qui est réellement écrit. */
export async function updateAiProposalPayload(supabase: TypedClient, params: { id: string; payload: Json }): Promise<void> {
  const { error } = await supabase.from("ai_proposals").update({ payload: params.payload }).eq("id", params.id);
  if (error) throw new Error(error.message);
}
