import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { parseTableSettings } from "@/src/core/campaigns/tableSettings";
import { direLeCombat } from "@/src/core/plume/combat";
import { COMBAT_SOURCE, memoireApres, resteARaconter } from "@/src/core/plume/combatAuJournal";
import type { FaitNarrable } from "@/src/core/plume/fait";
import { undoneEventIds, type JournalEvent } from "@/src/core/rules/turnUndo";
import type { Database, Json } from "@/src/types/database";
import { getCampaignTableSettingsRaw } from "@/src/server/repos/campaigns";
import { insertSessionEvent, listRecentEventsByKinds, nextEventSeq } from "@/src/server/repos/sessions";
import { getOrOpenSessionForCampaign } from "@/src/server/services/sessions";

type TypedClient = SupabaseClient<Database>;

/** Le tour en cours, même coupé par une réaction, et le texte d'avant. */
const EVENEMENTS_RELUS = 30;

/**
 * V4-313 — Raconte ce qui s'est passé au combat depuis le dernier texte : le
 * geste du personnage, puis le tour des autres. Le tour des PNJ peut s'arrêter
 * sur une réaction et reprendre plus tard : le même appel dit la suite.
 *
 * Le texte est du confort : un échec se journalise et ne retire rien au tour.
 *
 * Coût (docs/QUOTAS.md) : seulement après un geste ou un tour de combat, une
 * lecture bornée du journal, une des réglages, et un événement.
 */
export async function raconterLeCombat(supabase: TypedClient, p: { campaignId: string; enPlus?: readonly FaitNarrable[] }): Promise<void> {
  try {
    const sessionId = await getOrOpenSessionForCampaign(supabase, p.campaignId);
    const [lus, brut] = await Promise.all([
      listRecentEventsByKinds(supabase, sessionId, ["roll", "player_action", "rule_application", "system"], EVENEMENTS_RELUS),
      getCampaignTableSettingsRaw(supabase, p.campaignId),
    ]);
    const journal: JournalEvent[] = lus.map((e) => ({ id: e.id, seq: e.seq, kind: e.kind, actor: e.actor, payload: (e.payload as Record<string, unknown> | null) ?? {} }));
    const defaits = undoneEventIds([...journal].sort((a, b) => a.seq - b.seq));
    const reste = resteARaconter(journal.filter((e) => !defaits.has(e.id)), p.enPlus ?? []);
    if (!reste || reste.faits.length === 0) return;
    const { world_seed, recit } = parseTableSettings(brut);
    const dit = direLeCombat({ graine: world_seed, tour: `${reste.geste}:${reste.faits.length}:${journal[0]?.seq ?? 0}`, personne: recit.personne, crue: recit.violence_crue, registre: recit.registre_plume, richesse: recit.richesse_plume, faits: reste.faits, dejaDites: reste.dejaDites });
    if (!dit) return;
    await insertSessionEvent(supabase, {
      sessionId,
      seq: await nextEventSeq(supabase, sessionId),
      kind: "rule_application",
      actor: "system",
      actorUserId: null,
      // `combat_de`, pas `du_tour` : ce nom désigne la scène du tour, une seule par tour.
      payload: { __v: 1, source: COMBAT_SOURCE, combat_de: reste.geste, texte: dit.texte, tournures: memoireApres(reste.dejaDites, dit.tournures), changes_text: [], hints_text: [], ignored_text: [] } as unknown as Json,
    });
  } catch (erreur) {
    console.error("Combat impossible à raconter", erreur);
  }
}
