import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { mergeTableSettings, parseTableSettings, withPlayStyle, type CampaignTableSettings, type CampaignTableSettingsPatch } from "@/src/core/campaigns/tableSettings";
import type { PlayStyle } from "@/src/core/remote/feed";
import { getCampaignById, getCampaignTableSettingsRaw, updateCampaignTableSettings } from "@/src/server/repos/campaigns";
import { isWorldAdmin } from "@/src/server/services/permissions";

type TypedClient = SupabaseClient<Database>;

/** V3.1-108 — lecture des reglages de table : tout membre du monde (RLS de `campaigns`), complets avec les defauts. */
export async function readTableSettings(supabase: TypedClient, campaignId: string): Promise<CampaignTableSettings | "not_found"> {
  const raw = await getCampaignTableSettingsRaw(supabase, campaignId);
  return raw === undefined ? "not_found" : parseTableSettings(raw);
}

/**
 * V3.2-90 — la graine du monde de cette partie, à mêler aux tirages
 * (`src/core/worldgen/gameSeed.ts`). `0` (aucune) pour une campagne sans
 * graine ou introuvable : les tirages restent ceux d'avant.
 */
export async function readGameSeed(supabase: TypedClient, campaignId: string): Promise<number> {
  return parseTableSettings(await getCampaignTableSettingsRaw(supabase, campaignId)).world_seed;
}

/**
 * V3.1-108 — ecriture d'un reglage par le MJ. Refuse avant de dire si la
 * campagne existe ; la RLS (`campaigns_write` : is_world_admin) le
 * reverifierait de toute facon.
 */
export async function writeTableSettings(
  supabase: TypedClient,
  params: { userId: string; campaignId: string; patch: CampaignTableSettingsPatch }
): Promise<CampaignTableSettings | "forbidden" | "not_found"> {
  const campaign = await getCampaignById(supabase, params.campaignId);
  if (!campaign) return "not_found";
  if (!(await isWorldAdmin(supabase, { worldId: campaign.world_id, userId: params.userId }))) return "forbidden";
  const current = parseTableSettings(await getCampaignTableSettingsRaw(supabase, params.campaignId));
  const next = mergeTableSettings(current, params.patch);
  const written = await updateCampaignTableSettings(supabase, { campaignId: params.campaignId, settings: next as unknown as Json });
  return written ? next : "forbidden";
}

/**
 * ADR 0103 — change la façon de jouer (à table, à distance, les deux). Une
 * route à elle, appelée seulement après la confirmation de Gestion de
 * campagne : l'auteur ne veut jamais changer de mode par accident.
 */
export async function writePlayStyle(
  supabase: TypedClient,
  params: { userId: string; campaignId: string; playStyle: PlayStyle }
): Promise<CampaignTableSettings | "forbidden" | "not_found"> {
  const campaign = await getCampaignById(supabase, params.campaignId);
  if (!campaign) return "not_found";
  if (!(await isWorldAdmin(supabase, { worldId: campaign.world_id, userId: params.userId }))) return "forbidden";
  const current = parseTableSettings(await getCampaignTableSettingsRaw(supabase, params.campaignId));
  const next = withPlayStyle(current, params.playStyle);
  const written = await updateCampaignTableSettings(supabase, { campaignId: params.campaignId, settings: next as unknown as Json });
  return written ? next : "forbidden";
}
