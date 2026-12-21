import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { getCampaignById } from "@/src/server/repos/campaigns";
import { getCombatById, updateCombatParticipant, type CombatParticipantRow } from "@/src/server/repos/combats";
import { poserOffreDeReaction, regleDeRattrapage } from "@/src/core/rules/reactionsAuxEvenements";
import { turnStamp, turnUsageOf } from "@/src/core/rules/rollWindow";
import { rattrapeursPossibles } from "@/src/server/services/chuteAZero";
import { applySignedEngineChange } from "@/src/server/services/engineSigning";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-197 (Revitalisation, proposée) — à la table, des créatures du camp des personnages viennent de tomber à 0 PV :
 * pour chacune, l'offre de la rattraper se pose sous la ligne de chaque personnage qui le peut (`rattrapeursPossibles` ;
 * clé `reaction:rattraper--<règle>:<ligne tombée>`), que le MJ voit dans le suivi et la joueuse dans son écran de
 * combat. Rien n'est dépensé avant la réponse. En solo, la carte du fil s'en charge (le tour des PNJ attend).
 *
 * Coût : la partie (une lecture), seulement quand quelqu'un tombe ; puis, hors solo, le combat et, par créature tombée,
 * les fiches des autres PJ ; une écriture par offre posée.
 */
export async function offrirLesRattrapagesALaTable(
  supabase: TypedClient,
  p: { campaignId: string; combatId: string; tombes: readonly string[]; participants: readonly CombatParticipantRow[]; signe: boolean }
): Promise<string[]> {
  const campagne = await getCampaignById(supabase, p.campaignId);
  if (!campagne || campagne.mode === "solo") return [];
  const combat = await getCombatById(supabase, p.combatId);
  if (!combat || combat.status !== "running") return [];
  const stamp = turnStamp(combat.round, combat.turn_index);
  const faits: string[] = [];
  const lignes = p.participants.map((l) => ({ ...l }));
  for (const cle of p.tombes) {
    const tombee = lignes.find((l) => `participant:${l.id}` === cle || l.entity_id === cle);
    if (!tombee) continue;
    const qui = await rattrapeursPossibles(supabase, { tombee: { ...tombee, hp_current: 0 }, participants: lignes, round: combat.round, campaignId: p.campaignId, locale: "fr" });
    for (const r of qui) {
      const usage = poserOffreDeReaction(turnUsageOf(r.ligne.turn_usage), { regle: regleDeRattrapage(r.ruleKey), sourceId: tombee.id }, stamp);
      if (p.signe) await applySignedEngineChange(supabase, { campaignId: p.campaignId, changes: [{ kind: "turn_usage", id: r.ligne.id, turn_usage: usage }] });
      else await updateCombatParticipant(supabase, r.ligne.id, { turnUsage: usage as unknown as Json });
      const ligne = lignes.find((l) => l.id === r.ligne.id);
      if (ligne) ligne.turn_usage = usage as unknown as Json;
      faits.push(`${r.ligne.label} peut rattraper ${tombee.label} (${r.label}).`);
    }
  }
  return faits;
}
