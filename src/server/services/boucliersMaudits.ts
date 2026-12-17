import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { effectFromRow } from "@/src/core/rules/durableEffects";
import { rayonDAttraction } from "@/src/core/rules/maledictions";
import { listItemCurseEffectsForEntity } from "@/src/server/repos/activeEffects";
import { getClaimedCharacterEntityId, isCampaignGm, listCampaignCharacters } from "@/src/server/repos/campaigns";
import { getActiveCombatForCampaign, listCombatParticipants } from "@/src/server/repos/combats";
import { readCombatParticipantsSigned } from "@/src/server/services/engineSigning";

type TypedClient = SupabaseClient<Database>;

export interface PorteurDuBouclier {
  /** La ligne du personnage dans le combat. */
  id: string;
  label: string;
  rayonM: number;
}

/**
 * V4-95 (esquisse A) — les personnages du combat en cours dont la malédiction du Bouclier d'attraction des
 * projectiles tient, pour la pastille « Bouclier de X : à 3 m ? » de l'outil de dés (table sans positions).
 * Le MJ les voit tous ; une joueuse ne voit que son personnage (la malédiction d'un autre ne lui est pas dite),
 * pour le tir de la créature qu'elle pilote. Coût : le combat, ses lignes (lecture signée pour une joueuse), les
 * personnages, puis une lecture des malédictions d'objet par personnage retenu ; gardé 30 s côté client.
 */
export async function porteursDuBouclier(supabase: TypedClient, p: { campaignId: string; userId: string }): Promise<PorteurDuBouclier[]> {
  const estMj = await isCampaignGm(supabase, { campaignId: p.campaignId, userId: p.userId });
  const combat = await getActiveCombatForCampaign(supabase, p.campaignId);
  if (!combat) return [];
  const sien = estMj ? null : await getClaimedCharacterEntityId(supabase, { campaignId: p.campaignId, userId: p.userId });
  if (!estMj && !sien) return [];
  const [lignes, personnages] = await Promise.all([
    estMj ? listCombatParticipants(supabase, combat.id) : readCombatParticipantsSigned(supabase, { campaignId: p.campaignId, combatId: combat.id }),
    listCampaignCharacters(supabase, p.campaignId),
  ]);
  const pcs = new Set(personnages.filter((c) => c.is_pc).map((c) => c.entity_id));
  const siens = lignes.filter((l) => l.entity_id !== null && pcs.has(l.entity_id) && (estMj || l.entity_id === sien) && (l.hp_current ?? 1) > 0);
  const lus = await Promise.all(
    siens.map(async (l) => {
      const rayon = rayonDAttraction((await listItemCurseEffectsForEntity(supabase, l.entity_id!)).flatMap((r) => effectFromRow(r, l.entity_id!) ?? []));
      return rayon === null ? [] : [{ id: l.id, label: l.label, rayonM: rayon }];
    }),
  );
  return lus.flat();
}
