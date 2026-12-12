import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import { listCampaignCharacters } from "@/src/server/repos/campaigns";

/**
 * V4-162 — la ligne est-elle le personnage d'une joueuse ? Quand le MJ répond pour elle (elle joue sans
 * l'application, ou il saisit son dé), le journal le dit. Une lecture des personnages de la campagne.
 */
export async function reponseDUnePersonne(supabase: SupabaseClient<Database>, campaignId: string, ligne: Pick<CombatParticipantRow, "entity_id">): Promise<boolean> {
  if (!ligne.entity_id) return false;
  return (await listCampaignCharacters(supabase, campaignId)).some((c) => c.is_pc && c.entity_id === ligne.entity_id && c.user_id !== null);
}
