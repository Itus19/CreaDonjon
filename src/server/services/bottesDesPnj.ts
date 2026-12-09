import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { WeaponBlockData } from "@/src/core/schemas/rule-blocks";
import { listBlocksForRulesetEntries, listRulesetEntries } from "@/src/server/repos/rules";
import { getCampaignById } from "@/src/server/repos/campaigns";
import { entryNameFrom, walkRulesetChain } from "@/src/server/services/rules";

type TypedClient = SupabaseClient<Database>;

export interface ArmeAvecBotte {
  /** Le nom de la fiche (anglais du SRD) et sa traduction française : une attaque de PNJ nomme l'un ou l'autre. */
  noms: string[];
  botte: string;
}

/**
 * V4-119 — les armes du ruleset de la partie et leur botte, pour les PNJ qui
 * ont le trait Maîtrise des armes (`bottesDesPnj.ts`, noyau). La surcharge la
 * plus proche gagne, comme `fetchWeaponPool`.
 *
 * Coût (docs/QUOTAS.md) : la campagne, la chaîne de rulesets, puis deux
 * lectures par maillon (les armes et leurs blocs) ; seulement quand un PNJ qui
 * a le trait est au combat, une fois par tour des PNJ.
 */
export async function armesAvecBottes(supabase: TypedClient, campaignId: string): Promise<ArmeAvecBotte[]> {
  const campaign = await getCampaignById(supabase, campaignId);
  if (!campaign?.ruleset_id) return [];
  const chain = await walkRulesetChain(supabase, campaign.ruleset_id);
  const vues = new Set<string>();
  const armes: ArmeAvecBotte[] = [];
  for (const link of chain) {
    const entries = (await listRulesetEntries(supabase, link.rulesetId, { entryTypes: ["weapon"], locale: "fr" })).filter((e) => !vues.has(e.entry_key));
    if (entries.length === 0) continue;
    for (const e of entries) vues.add(e.entry_key);
    const blocs = await listBlocksForRulesetEntries(supabase, entries.map((e) => e.id));
    const parEntree = new Map(blocs.filter((b) => b.block_type === "weapon").map((b) => [b.entry_id, b.data as WeaponBlockData]));
    for (const e of entries) {
      const cle = parEntree.get(e.id)?.mastery?.key;
      if (!cle) continue;
      armes.push({ noms: [entryNameFrom(e), ...(e.translated_name ? [e.translated_name] : [])], botte: cle.replace(/^weapon-mastery-/, "") });
    }
  }
  return armes;
}
