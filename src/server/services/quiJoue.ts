import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { isCampaignMember, listCampaignMembers, type CampaignRow } from "@/src/server/repos/campaigns";

/**
 * Qui joue une partie solo. Une partie solo naît sans MJ humain : son
 * `gm_user_id` reste `null` (docs/SCHEMA.md §11), et la personne qui joue est
 * celle qui l'a créée, seule membre de la partie. Une partie d'avant peut
 * porter cette personne dans `gm_user_id` : elle se lit encore.
 */
type Partie = Pick<CampaignRow, "id" | "mode" | "gm_user_id">;

/** Cette personne joue-t-elle cette partie solo ? Une lecture, seulement quand la partie n'a pas de MJ. */
export async function joueCeSolo(supabase: SupabaseClient<Database>, partie: Partie, userId: string): Promise<boolean> {
  if (partie.mode !== "solo") return false;
  if (partie.gm_user_id !== null) return partie.gm_user_id === userId;
  return isCampaignMember(supabase, { campaignId: partie.id, userId });
}

/** Au nom de qui écrire ce que le moteur fait seul : le MJ, ou la personne qui joue le solo. */
export async function quiTientLaPartie(supabase: SupabaseClient<Database>, partie: Partie): Promise<string | null> {
  if (partie.gm_user_id !== null || partie.mode !== "solo") return partie.gm_user_id;
  return (await listCampaignMembers(supabase, partie.id))[0]?.user_id ?? null;
}
