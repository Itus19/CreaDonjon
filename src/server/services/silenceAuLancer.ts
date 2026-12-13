import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { ETAT_SOUS_SILENCE } from "@/src/core/rules/zones";
import { getActiveCombatForCampaign } from "@/src/server/repos/combats";
import { listCampaignCharacters } from "@/src/server/repos/campaigns";
import { readCombatParticipantsSigned } from "@/src/server/services/engineSigning";
import { etatsDeLaSceneDeLaLigne } from "@/src/server/services/zonesLecture";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-143 (Silence) — le lanceur se tient-il dans une zone de silence du combat
 * en cours ? « Il est impossible de lancer un sort doté d'une composante
 * verbale depuis l'intérieur de cette Sphère. » Lu par `castSpell`, pour la
 * table comme pour le solo.
 *
 * Coût (QUOTAS) : seulement pour un sort à composante verbale dans une
 * campagne ; le combat en cours (une lecture), puis, s'il tourne, ses lignes
 * par une lecture signée (la joueuse ne lit pas `combat_participants`) et les
 * personnages de la campagne ; les effets du combat seulement si un objet de
 * sort est posé. Une panne laisse lancer (le MJ arbitre) et se voit en console.
 */
export async function lanceurSousSilence(supabase: TypedClient, params: { campaignId: string; entityId: string; callerIsGm: boolean }): Promise<boolean> {
  try {
    const combat = await getActiveCombatForCampaign(supabase, params.campaignId);
    if (!combat || combat.status !== "running") return false;
    const lignes = await readCombatParticipantsSigned(supabase, { campaignId: params.campaignId, combatId: combat.id });
    const ligne = lignes.find((l) => l.entity_id === params.entityId);
    if (!ligne) return false;
    const pcEntityIds = new Set((await listCampaignCharacters(supabase, params.campaignId)).filter((c) => c.is_pc).map((c) => c.entity_id));
    const etats = await etatsDeLaSceneDeLaLigne(supabase, { campaignId: params.campaignId, combatId: combat.id, lignes, pcEntityIds, callerIsGm: params.callerIsGm, ligne });
    return etats.includes(ETAT_SOUS_SILENCE);
  } catch (e) {
    console.error("Lecture du Silence impossible au lancer : le sort part, le MJ arbitre", params.entityId, e);
    return false;
  }
}
