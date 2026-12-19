import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { getCombatById, getCombatParticipantById, updateCombatParticipant, type CombatParticipantRow } from "@/src/server/repos/combats";
import { turnStamp, turnUsageOf } from "@/src/core/rules/rollWindow";
import { reductionsDuTour, type ReductionDeFiche } from "@/src/core/rules/reductionDuTour";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-195 (Résistance, le sort mineur) — à la table, la réduction d'un dé ne joue
 * qu'une fois par tour : celles encore libres à ce tour, et, quand l'appelant
 * dit quels dégâts tombent (`typesSubis`), l'usage noté sur le compte de tour de
 * la ligne (`turn_usage.once`). Coût : rien sans réduction sur la fiche ; sinon
 * le combat et la ligne relue (deux coups du même tour dans une requête voient
 * le premier usage), plus une écriture quand une réduction est employée.
 */
export async function reductionsALaTable<R extends ReductionDeFiche>(
  supabase: TypedClient,
  p: { target: CombatParticipantRow; reductions: readonly R[]; typesSubis?: readonly string[] },
): Promise<R[]> {
  if (p.reductions.length === 0) return [];
  const [combat, ligne] = await Promise.all([getCombatById(supabase, p.target.combat_id), getCombatParticipantById(supabase, p.target.id)]);
  const stamp = combat ? turnStamp(combat.round, combat.turn_index) : null;
  const { gardees, usage } = reductionsDuTour({ reductions: p.reductions, usage: turnUsageOf((ligne ?? p.target).turn_usage), stamp, ...(p.typesSubis ? { typesSubis: p.typesSubis } : {}) });
  if (usage) {
    try {
      await updateCombatParticipant(supabase, p.target.id, { turnUsage: usage as unknown as Json });
    } catch (e: unknown) {
      // L'usage non noté laisse la réduction rejouer à ce tour ; le coup en cours la garde, et le journal serveur le dit.
      console.error("Usage de la réduction de dégâts non noté", p.target.id, e);
    }
  }
  return gardees;
}
