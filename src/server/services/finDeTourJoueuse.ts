import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { claimTurnEndRequest, dropTurnEndRequest, getCombatById, getTurnEndRequest, listCombatParticipants, requestOwnTurnEnd, type CombatRow } from "@/src/server/repos/combats";
import { getCampaignById } from "@/src/server/repos/campaigns";
import { parseTableSettings } from "@/src/core/campaigns/tableSettings";
import { lireDemandeDeFinDeTour, verdictDeLaDemande } from "@/src/core/rules/finDeTour";
import { orderParticipants } from "@/src/server/services/combats";
import { advanceCombatTurnWithPcStart } from "@/src/server/services/debutDeTour";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-170 (ADR 0177) — côté joueuse : déposer la demande. Le combat doit être
 * celui de la campagne de l'adresse ; le reste (sa ligne, son tour, le droit
 * de la table) est vérifié par `public.end_own_turn`, avec son propre compte.
 * Coût : une lecture du combat, un appel de fonction.
 */
export async function demanderLaFinDeSonTour(
  supabase: TypedClient,
  p: { campaignId: string; combatId: string; participantId: string; round: number; turnIndex: number }
): Promise<"deposee" | "refusee"> {
  const combat = await getCombatById(supabase, p.combatId);
  // Un combat invisible (autre monde) et un combat d'une autre campagne répondent pareil : rien ne se trahit.
  if (!combat || combat.campaign_id !== p.campaignId) return "refusee";
  return (await requestOwnTurnEnd(supabase, p)) ? "deposee" : "refusee";
}

export type FinDeTourHonoree = { kind: "aucune" } | { kind: "perimee" } | { kind: "passee"; combat: CombatRow };

/**
 * V4-170 — côté MJ : l'écran de bataille a vu une demande (temps réel de
 * `combats`). Le serveur juge avec l'ordre du tour (`orderParticipants`) que
 * c'est bien le tour de la ligne demandée, prend la demande d'une écriture
 * conditionnelle (un seul onglet la prend), puis fait passer le tour comme au
 * clic du MJ (`advanceCombatTurnWithPcStart`). Jamais « précédent ».
 * Coût : le combat, sa demande, ses lignes, la campagne (quatre lectures),
 * une écriture, puis la bascule habituelle.
 */
export async function honorerLaFinDeTour(supabase: TypedClient, p: { combatId: string; actorUserId: string }): Promise<FinDeTourHonoree> {
  const combat = await getCombatById(supabase, p.combatId);
  if (!combat) return { kind: "aucune" };
  const demande = lireDemandeDeFinDeTour(await getTurnEndRequest(supabase, combat.id));
  if (!demande) return { kind: "aucune" };
  const [lignes, campagne] = await Promise.all([listCombatParticipants(supabase, combat.id), getCampaignById(supabase, combat.campaign_id)]);
  const permis = campagne !== null && parseTableSettings(campagne.table_settings).player_can_end_turn;
  const verdict = verdictDeLaDemande(demande, { status: combat.status, round: combat.round, turnIndex: combat.turn_index }, orderParticipants(lignes).map((l) => l.id), permis);
  if (verdict === "perimee") {
    await dropTurnEndRequest(supabase, combat.id);
    return { kind: "perimee" };
  }
  if (!(await claimTurnEndRequest(supabase, combat.id, { round: combat.round, turnIndex: combat.turn_index }))) return { kind: "aucune" };
  return { kind: "passee", combat: await advanceCombatTurnWithPcStart(supabase, { combatId: combat.id, actorUserId: p.actorUserId }) };
}
