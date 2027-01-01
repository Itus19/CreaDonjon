import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { mergeTableSettings, parseTableSettings, withPlayStyle, type CampaignTableSettings, type CampaignTableSettingsPatch } from "@/src/core/campaigns/tableSettings";
import type { RecitSettings } from "@/src/core/campaigns/recit";
import type { VoixEcrites } from "@/src/core/plume/voix";
import type { PlayStyle } from "@/src/core/remote/feed";
import { getActiveCombatForCampaign, updateCombat } from "@/src/server/repos/combats";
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

/** V5-28 — ce que lisent les années qui passent : la graine de la partie, et si l'âge use le corps, en une lecture. */
export async function readReglagesDesAnnees(supabase: TypedClient, campaignId: string): Promise<{ graine: number; vieillesse: boolean }> {
  const lus = parseTableSettings(await getCampaignTableSettingsRaw(supabase, campaignId));
  return { graine: lus.world_seed, vieillesse: lus.aging };
}

/** V4-308 — ce que lit la scène du tour : la graine de la partie et le réglage du récit, en une lecture. */
export async function readReglagesDuRecit(supabase: TypedClient, campaignId: string): Promise<{ graine: number; recit: RecitSettings }> {
  const lus = parseTableSettings(await getCampaignTableSettingsRaw(supabase, campaignId));
  return { graine: lus.world_seed, recit: lus.recit };
}

/** V4-309 — ce que lit une réplique : la graine de la partie et le réglage des voix écrites, en une lecture. */
export async function readReglagesDeLaParole(supabase: TypedClient, campaignId: string): Promise<{ graine: number; voix: VoixEcrites; themesDurs?: boolean }> {
  const lus = parseTableSettings(await getCampaignTableSettingsRaw(supabase, campaignId));
  return { graine: lus.world_seed, voix: lus.recit.voix, themesDurs: lus.recit.themes_durs };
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

/**
 * V4-174 — le MJ montre ou cache le plan aux joueuses à distance. Écrit le
 * réglage, puis « touche » le combat en cours (même valeur de lumière, le
 * déclencheur de `updated_at` fait le reste) : c'est la ligne que les joueuses
 * écoutent, elles relisent donc leur vue sans lecture de plus.
 */
export async function writePlanMontre(
  supabase: TypedClient,
  params: { userId: string; campaignId: string; shown: boolean }
): Promise<CampaignTableSettings | "forbidden" | "not_found"> {
  const result = await writeTableSettings(supabase, { userId: params.userId, campaignId: params.campaignId, patch: { remote_plan_shown: params.shown } });
  if (typeof result === "string") return result;
  const combat = await getActiveCombatForCampaign(supabase, params.campaignId);
  if (combat) await updateCombat(supabase, combat.id, { lighting: combat.lighting as "sunlight" | "bright" | "dim" | "dark" });
  return result;
}
