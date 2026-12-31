import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { getCampaignTableSettingsRaw, updateCampaignTableSettings } from "@/src/server/repos/campaigns";
import { listCampaigns } from "@/src/server/services/campaignSummary";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { parseTableSettings } from "@/src/core/campaigns/tableSettings";
import { blocsPourLaTable, histoireMontree, type Devoilement } from "@/src/core/rules/monstresDevoiles";
import type { RuleRefPreview } from "@/src/server/services/refPreview";

type TypedClient = SupabaseClient<Database>;

/** V4-463 — ce qui est dévoilé à la campagne du monde. Sans campagne : rien. Coût (QUOTAS) : deux lectures. */
export async function devoilementsDuMonde(
  supabase: TypedClient,
  worldId: string
): Promise<{ campaignId: string | null; devoiles: Record<string, Devoilement> }> {
  const campaignId = (await listCampaigns(supabase, worldId))[0]?.id ?? null;
  if (!campaignId) return { campaignId: null, devoiles: {} };
  const settings = parseTableSettings(await getCampaignTableSettingsRaw(supabase, campaignId));
  return { campaignId, devoiles: settings.monstres_devoiles };
}

/** Écrit par le MJ seulement : la RLS des campagnes ne distingue pas les membres, le refus est ici. */
export async function ecrireDevoilement(
  supabase: TypedClient,
  params: { userId: string; worldId: string; entryKey: string; devoilement: Devoilement }
): Promise<"ok" | "forbidden" | "no_campaign"> {
  if (!(await isWorldAdmin(supabase, { worldId: params.worldId, userId: params.userId }))) return "forbidden";
  const campaignId = (await listCampaigns(supabase, params.worldId))[0]?.id ?? null;
  if (!campaignId) return "no_campaign";
  const current = parseTableSettings(await getCampaignTableSettingsRaw(supabase, campaignId));
  const devoiles = { ...current.monstres_devoiles };
  const d = params.devoilement;
  if (!d.histoire && !d.fiche && d.texte.trim() === "") delete devoiles[params.entryKey];
  else devoiles[params.entryKey] = d;
  const written = await updateCampaignTableSettings(supabase, {
    campaignId,
    settings: { ...current, monstres_devoiles: devoiles } as unknown as Json,
  });
  return written ? "ok" : "forbidden";
}

/**
 * Les bulles au survol d'une fiche du wiki : un monstre caché n'en a pas (le
 * lien redevient du texte) ; sans ses caractéristiques, la bulle montre son
 * histoire, jamais le résumé chiffré.
 */
export async function bullesPourLaPersonne(
  supabase: TypedClient,
  worldId: string,
  userId: string | null,
  refs: Record<string, RuleRefPreview>
): Promise<Record<string, RuleRefPreview>> {
  if (!Object.values(refs).some((r) => r.entryType === "monster")) return refs;
  if (userId && (await isWorldAdmin(supabase, { worldId, userId }))) return refs;
  const { devoiles } = await devoilementsDuMonde(supabase, worldId);
  const lues: Record<string, RuleRefPreview> = {};
  for (const [cle, bulle] of Object.entries(refs)) {
    const d = devoiles[cle];
    if (bulle.entryType !== "monster" || d?.fiche) lues[cle] = bulle;
    else {
      const histoire = histoireMontree(d);
      if (histoire) lues[cle] = { ...bulle, excerpt: histoire.length > 240 ? `${histoire.slice(0, 240)}…` : histoire };
    }
  }
  return lues;
}

/** Les blocs demandés par lot, tels que la personne connectée peut les lire. */
export async function blocsPourLaPersonne<B extends { blockType: string; data: unknown }>(
  supabase: TypedClient,
  worldId: string,
  userId: string | null,
  parCle: Record<string, B[]>
): Promise<Record<string, B[]>> {
  if (!Object.values(parCle).some((blocs) => blocs.some((b) => b.blockType === "stat_block"))) return parCle;
  if (userId && (await isWorldAdmin(supabase, { worldId, userId }))) return parCle;
  return blocsPourLaTable(parCle, (await devoilementsDuMonde(supabase, worldId)).devoiles);
}
