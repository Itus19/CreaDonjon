import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";

type TypedClient = SupabaseClient<Database>;

/**
 * V3.1-130 (ADR 0060 §3, ADR 0073) — les effets qui durent, en base. Un
 * porteur par ligne : une fiche (`entity_id`, un PJ) ou une instance de combat
 * (`combat_participant_id`). Les droits sont ceux de la RLS : `can_edit_entity`
 * pour une fiche, administrateur du monde pour une instance ; un joueur qui
 * pose un effet sur ce qu'il ne peut pas écrire passe par le changement signé.
 */

export const ACTIVE_EFFECT_COLUMNS = "id, entity_id, combat_participant_id, campaign_id, source_kind, source_key, label, modifiers, duration, payload, created_at";

export interface ActiveEffectRow {
  id: string;
  entity_id: string | null;
  combat_participant_id: string | null;
  campaign_id: string;
  source_kind: string;
  source_key: string | null;
  label: string;
  modifiers: Json;
  duration: Json;
  payload: Json;
  created_at: string;
}

/** Les effets posés par une règle sur une fiche, dans une campagne. */
export async function listFeatureEffectsForEntity(supabase: TypedClient, entityId: string, campaignId: string): Promise<ActiveEffectRow[]> {
  const { data, error } = await supabase
    .from("entity_active_effects")
    .select(ACTIVE_EFFECT_COLUMNS)
    .eq("entity_id", entityId)
    .eq("campaign_id", campaignId)
    .eq("source_kind", "feature")
    .order("created_at");
  if (error) throw new Error(error.message);
  return data;
}

/** Les effets d'une campagne posés par une règle sur des fiches OU des instances (une seule requête, pour la bascule de tour). */
export async function listFeatureEffectsForBearers(
  supabase: TypedClient,
  params: { campaignId: string; entityIds: readonly string[]; participantIds: readonly string[] }
): Promise<ActiveEffectRow[]> {
  const filtres = [
    ...(params.entityIds.length > 0 ? [`entity_id.in.(${params.entityIds.join(",")})`] : []),
    ...(params.participantIds.length > 0 ? [`combat_participant_id.in.(${params.participantIds.join(",")})`] : []),
  ];
  if (filtres.length === 0) return [];
  const { data, error } = await supabase
    .from("entity_active_effects")
    .select(ACTIVE_EFFECT_COLUMNS)
    .eq("campaign_id", params.campaignId)
    .eq("source_kind", "feature")
    .or(filtres.join(","))
    .order("created_at");
  if (error) throw new Error(error.message);
  return data;
}

/**
 * V4-195 (Charmé à la table, hors combat) — les effets posés hors combat (sur une entité) dont la source est
 * `sourceId` et qui portent l'état Charmé : une requête, filtrée sur la charge stockée.
 */
export async function listCharmesHorsCombatDeLaSource(supabase: TypedClient, params: { campaignId: string; sourceId: string }): Promise<ActiveEffectRow[]> {
  const { data, error } = await supabase
    .from("entity_active_effects")
    .select(ACTIVE_EFFECT_COLUMNS)
    .eq("campaign_id", params.campaignId)
    .eq("source_kind", "feature")
    .not("entity_id", "is", null)
    .contains("payload", { source: params.sourceId, conditions: ["charmed"] })
    .order("created_at");
  if (error) throw new Error(error.message);
  return data;
}

export interface NewFeatureEffect {
  campaignId: string;
  bearer: { entityId: string } | { participantId: string };
  label: string;
  sourceKey: string;
  modifiers: Json;
  duration: Json;
  payload: Json;
}

export async function insertFeatureEffect(supabase: TypedClient, e: NewFeatureEffect): Promise<ActiveEffectRow> {
  const { data, error } = await supabase
    .from("entity_active_effects")
    .insert({
      campaign_id: e.campaignId,
      ...("entityId" in e.bearer ? { entity_id: e.bearer.entityId } : { combat_participant_id: e.bearer.participantId }),
      source_kind: "feature",
      source_key: e.sourceKey,
      label: e.label,
      modifiers: e.modifiers,
      duration: e.duration,
      payload: e.payload,
    })
    .select(ACTIVE_EFFECT_COLUMNS)
    .single();
  if (error) throw new Error(error.message);
  return data;
}

/** V4-175 — les effets du retour d'entre les morts d'une campagne (`payload.malusDuRetour` posé), tous porteurs. */
export async function listReturnPenaltyEffects(supabase: TypedClient, campaignId: string): Promise<ActiveEffectRow[]> {
  const { data, error } = await supabase
    .from("entity_active_effects")
    .select(ACTIVE_EFFECT_COLUMNS)
    .eq("campaign_id", campaignId)
    .eq("source_kind", "feature")
    .not("payload->malusDuRetour", "is", null);
  if (error) throw new Error(error.message);
  return data;
}

export async function updateFeatureEffect(supabase: TypedClient, id: string, patch: { duration?: Json; payload?: Json; modifiers?: Json; label?: string }): Promise<void> {
  const { error } = await supabase.from("entity_active_effects").update(patch).eq("id", id);
  if (error) throw new Error(error.message);
}

export async function deleteFeatureEffect(supabase: TypedClient, id: string): Promise<void> {
  const { error } = await supabase.from("entity_active_effects").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

/**
 * V4-146 — les effets d'une fiche liés à des objets (`payload.item`, Arme sacrée) tombent quand ces objets quittent la
 * main, dans toutes ses campagnes. Rend le nombre retiré.
 */
export async function deleteEffectsBoundToItems(supabase: TypedClient, params: { entityId: string; itemRefs: readonly string[] }): Promise<number> {
  if (params.itemRefs.length === 0) return 0;
  const { data, error } = await supabase
    .from("entity_active_effects")
    .delete()
    .eq("entity_id", params.entityId)
    .in("payload->>item", [...params.itemRefs])
    .select("id");
  if (error) throw new Error(error.message);
  return (data ?? []).length;
}

/** V3-F2 — les effets posés sur un personnage depuis le début d'un tour se retirent avec lui. Rend le nombre retiré. */
export async function deleteFeatureEffectsCreatedSince(supabase: TypedClient, params: { entityId: string; campaignId: string; since: string }): Promise<number> {
  const { data, error } = await supabase
    .from("entity_active_effects")
    .delete()
    .eq("entity_id", params.entityId)
    .eq("campaign_id", params.campaignId)
    .gte("created_at", params.since)
    .select("id");
  if (error) throw new Error(error.message);
  return (data ?? []).length;
}

/** V5-41 — les effets posés depuis un moment sur cette fiche et sur les lignes de combat de la campagne : ce qu'un round repris retire. */
export async function listEffectsCreatedSince(supabase: TypedClient, params: { entityId: string; campaignId: string; since: string }): Promise<ActiveEffectRow[]> {
  const { data, error } = await supabase
    .from("entity_active_effects")
    .select(ACTIVE_EFFECT_COLUMNS)
    .eq("campaign_id", params.campaignId)
    .or(`entity_id.eq.${params.entityId},combat_participant_id.not.is.null`)
    .gte("created_at", params.since);
  if (error) throw new Error(error.message);
  return data;
}

/** V3.2-119 — les effets posés sur des lignes de combat de la campagne depuis le début d'un tour se retirent avec lui. Rend le nombre retiré. */
export async function deleteParticipantFeatureEffectsCreatedSince(supabase: TypedClient, params: { campaignId: string; since: string }): Promise<number> {
  const { data, error } = await supabase
    .from("entity_active_effects")
    .delete()
    .eq("campaign_id", params.campaignId)
    .not("combat_participant_id", "is", null)
    .gte("created_at", params.since)
    .select("id");
  if (error) throw new Error(error.message);
  return (data ?? []).length;
}

/**
 * V4-95 — les malédictions d'objet que porte une fiche (`payload.malediction.objet` posé), toutes campagnes : elles
 * retiennent le lien et, pour l'Armure démoniaque, l'objet lui-même. Une requête, seulement quand on délie ou ôte.
 */
/** V4-118 (H12) : les effets de la fiche qui la retiennent à un objet (restriction `keep_item`), toutes campagnes. */
export async function listKeepItemEffectsForEntity(supabase: TypedClient, entityId: string): Promise<ActiveEffectRow[]> {
  const { data, error } = await supabase
    .from("entity_active_effects")
    .select(ACTIVE_EFFECT_COLUMNS)
    .eq("entity_id", entityId)
    .eq("source_kind", "feature")
    .contains("payload", { restrictions: ["keep_item"] });
  if (error) throw new Error(error.message);
  return data;
}

export async function listItemCurseEffectsForEntity(supabase: TypedClient, entityId: string): Promise<ActiveEffectRow[]> {
  const { data, error } = await supabase
    .from("entity_active_effects")
    .select(ACTIVE_EFFECT_COLUMNS)
    .eq("entity_id", entityId)
    .eq("source_kind", "feature")
    .not("payload->malediction->objet", "is", null);
  if (error) throw new Error(error.message);
  return data;
}
