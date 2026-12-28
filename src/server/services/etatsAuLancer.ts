import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { ForcedSaveFailuresBlockData } from "@/src/core/schemas/rule-blocks/blocks";
import { clesDesEtatsAuLancer, etatsTenusDuLancer } from "@/src/core/rules/forcedSaveFailure";
import { EMPTY_TURN_USAGE, zTurnUsage } from "@/src/core/rules/rollWindow";
import { ownTurnStamp } from "@/src/core/rules/turnBudget";
import { getActiveCombatForCampaign, listCombatParticipants } from "@/src/server/repos/combats";
import { orderParticipants } from "@/src/server/services/combatOrder";
import { readCombatParticipantsSigned } from "@/src/server/services/engineSigning";
import { reecrireLesUsagesDuTour } from "@/src/server/services/turnBudgetWrite";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-197 (Embuscade magique, « contre ce sort pendant ce tour ») — les états de la lanceuse qui comptent pour une
 * sauvegarde contre ce sort : ceux qu'elle porte, plus ceux qu'elle portait en le lançant plus tôt dans SON tour (le sort
 * fait tomber l'Invisibilité ; la seconde sauvegarde du même tour garde le désavantage). Ceux qu'elle porte au lancer
 * sont datés de son tour, sur son compte de tour.
 *
 * `tour` : `"table"` lit si c'est son tour sur l'ordre du combat ; `"solo"`, le personnage lance pendant son tour (en
 * solo, l'ordre ne bouge pas). Hors de son tour, rien n'est gardé ni relu.
 *
 * Coût (QUOTAS) : rien sans règle `for_the_turn` ; sinon le combat et ses lignes, et une écriture la première fois
 * qu'un état est gardé pour ce sort ce tour.
 */
export async function etatsDeLaLanceuseCeTour(
  supabase: TypedClient,
  p: {
    campaignId: string;
    entityId: string;
    callerIsGm: boolean;
    regles: ForcedSaveFailuresBlockData["failures"];
    spellKey: string;
    casterConditions: readonly string[];
    tour: "table" | "solo";
  },
): Promise<string[]> {
  const actuels = [...p.casterConditions];
  if (!p.regles.some((r) => r.for_the_turn)) return actuels;
  const combat = await getActiveCombatForCampaign(supabase, p.campaignId);
  if (!combat || combat.status !== "running") return actuels;
  const lignes = p.callerIsGm ? await listCombatParticipants(supabase, combat.id) : await readCombatParticipantsSigned(supabase, { campaignId: p.campaignId, combatId: combat.id });
  const ligne = lignes.find((l) => l.entity_id === p.entityId);
  if (!ligne) return actuels;
  const ordre = Math.max(0, orderParticipants(lignes).findIndex((o) => o.id === ligne.id));
  if (p.tour === "table" && combat.turn_index !== ordre) return actuels;
  const stamp = ownTurnStamp({ round: combat.round, turnIndex: combat.turn_index }, ordre);
  const lu = zTurnUsage.safeParse(ligne.turn_usage);
  const once = (lu.success ? lu.data : EMPTY_TURN_USAGE).once;
  const aGarder = clesDesEtatsAuLancer(p.regles, p.spellKey, actuels).filter((cle) => once[cle] !== stamp);
  if (aGarder.length > 0) {
    await reecrireLesUsagesDuTour(supabase, { campaignId: p.campaignId, actor: { participantId: ligne.id }, callerIsGm: p.callerIsGm }, (o, s) => ({ ...o, ...Object.fromEntries(aGarder.map((cle) => [cle, s])) }));
  }
  return [...new Set([...actuels, ...etatsTenusDuLancer(p.regles, p.spellKey, once, stamp)])];
}
