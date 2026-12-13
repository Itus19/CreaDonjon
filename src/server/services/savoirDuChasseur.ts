import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { DAMAGE_TYPE_LABELS_FR } from "@/src/core/rules/npcRolls";
import { MARQUE_DU_CHASSEUR, SAVOIR_DU_CHASSEUR, savoirDuChasseur } from "@/src/core/rules/rodeur";
import { getActiveCombatForCampaign } from "@/src/server/repos/combats";
import { getClaimedCharacterEntityId, listCampaignCharacters } from "@/src/server/repos/campaigns";
import { getCampaign } from "@/src/server/services/campaigns";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { readCombatParticipantsSigned } from "@/src/server/services/engineSigning";
import { effetsDuCombat, marquesSurLaCible } from "@/src/server/services/marquesEtTransferts";
import { targetDamageDefenses } from "@/src/server/services/targetedRoll";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-173 (Savoir du chasseur, Chasseur 3 ; esquisse 4A) — ce que la joueuse
 * sait des créatures qui portent SA Marque du chasseur : leurs Immunités,
 * Résistances et Vulnérabilités, par ligne du combat. Rendu à elle seule, et
 * seulement tant que la Marque tient : la visibilité se tranche ici (règle 5),
 * jamais en masquant côté client.
 *
 * Coût (docs/QUOTAS.md) : rien sans personnage ; sa fiche (pour l'aptitude) ;
 * avec l'aptitude, les lignes du combat et ses effets (lecture signée), puis la
 * fiche de chaque proie marquée. Appelé par l'écran seulement quand la fiche
 * porte l'aptitude et que le combat change.
 */
export async function savoirDuChasseurALaTable(supabase: TypedClient, p: { campaignId: string; userId: string; locale: Locale }): Promise<Record<string, string>> {
  const mine = await getClaimedCharacterEntityId(supabase, { campaignId: p.campaignId, userId: p.userId });
  if (!mine) return {};
  const ctx = await resolveCharacterActionContext(supabase, mine, p.campaignId, p.locale);
  if (!ctx || !ctx.sheet.features.some((f) => f.key === SAVOIR_DU_CHASSEUR)) return {};
  const combat = await getActiveCombatForCampaign(supabase, p.campaignId);
  const campaign = await getCampaign(supabase, p.campaignId);
  if (!combat || !campaign) return {};
  const lignes = await readCombatParticipantsSigned(supabase, { campaignId: p.campaignId, combatId: combat.id });
  const pcEntityIds = new Set((await listCampaignCharacters(supabase, p.campaignId)).filter((c) => c.is_pc).map((c) => c.entity_id));
  const effets = await effetsDuCombat(supabase, { campaignId: p.campaignId, combatId: combat.id, participants: lignes, pcEntityIds, callerIsGm: false });
  const out: Record<string, string> = {};
  for (const ligne of lignes) {
    if (!marquesSurLaCible(effets, ligne, mine, pcEntityIds).marques.includes(MARQUE_DU_CHASSEUR)) continue;
    const isPc = ligne.entity_id !== null && pcEntityIds.has(ligne.entity_id);
    const defenses = await targetDamageDefenses(supabase, { target: ligne, isPc, campaignId: p.campaignId, worldId: campaign.worldId, locale: p.locale });
    out[ligne.id] = savoirDuChasseur(defenses ?? { resist: [], vulnerable: [], immune: [] }, (t) => DAMAGE_TYPE_LABELS_FR[t] ?? t);
  }
  return out;
}
