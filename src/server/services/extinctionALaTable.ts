import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { getCombatById, getCombatParticipantById, listCombatParticipants, listPlayerCombatViewRows, type CombatParticipantRow } from "@/src/server/repos/combats";
import { getClaimedCharacterEntityId, listCampaignCharacters } from "@/src/server/repos/campaigns";
import { deleteFeatureEffect } from "@/src/server/repos/activeEffects";
import { checkCombatAccess, journalCombatEvent } from "@/src/server/services/combats";
import { readCombatParticipantsSigned } from "@/src/server/services/engineSigning";
import { effetsDuCombat, porteurDeLaLigne } from "@/src/server/services/marquesEtTransferts";
import { applyResolvedEffects } from "@/src/server/services/targetedRoll";
import { spendTurnBudgetFor } from "@/src/server/services/turnBudgetWrite";
import { estEnFeu } from "@/src/server/services/zonesLecture";

type TypedClient = SupabaseClient<Database>;

export type ExtinctionResult =
  | { ok: true; eteint: boolean; phrase: string; over: boolean }
  | { ok: false; reason: "not_found" | "not_running" | "no_character" | "not_yours" | "not_burning" };

/**
 * V4-132 (esquisse A) — « Éteindre les flammes » à la table : une créature en
 * feu (feu grégeois) prend une action pour se rouler par terre ; elle tombe À
 * terre et l'effet « En feu » prend fin. Le MJ fait agir tout le monde ; une
 * joueuse, son seul PJ (revérifié ici, comme pour se libérer d'une zone). Un
 * état qui interdit l'action (Neutralisé) ne paie rien et n'éteint rien.
 *
 * Coût (docs/QUOTAS.md) : le combat, l'accès, les lignes, les effets du
 * combat (une lecture), une écriture du compte du tour, la suppression de
 * l'effet, l'écriture de l'état À terre, une ligne de journal.
 */
export async function eteindreLesFlammes(
  supabase: TypedClient,
  params: { campaignId: string; combatId: string; participantId: string; userId: string },
): Promise<ExtinctionResult> {
  const combat = await getCombatById(supabase, params.combatId);
  if (!combat || combat.campaign_id !== params.campaignId) return { ok: false, reason: "not_found" };
  if (combat.status !== "running") return { ok: false, reason: "not_running" };
  const callerIsGm = (await checkCombatAccess(supabase, { userId: params.userId, campaignId: params.campaignId, combatId: params.combatId, participantId: params.participantId })) === "ok";

  let lignes: CombatParticipantRow[];
  let mine: string | null = null;
  if (callerIsGm) {
    const row = await getCombatParticipantById(supabase, params.participantId);
    if (!row || row.combat_id !== combat.id) return { ok: false, reason: "not_found" };
    lignes = await listCombatParticipants(supabase, combat.id);
  } else {
    mine = await getClaimedCharacterEntityId(supabase, { campaignId: params.campaignId, userId: params.userId });
    if (!mine) return { ok: false, reason: "no_character" };
    const vue = (await listPlayerCombatViewRows(supabase, combat.id))?.find((r) => r.id === params.participantId);
    if (!vue) return { ok: false, reason: "not_found" };
    if (vue.side !== "ally" || vue.entity_id !== mine) return { ok: false, reason: "not_yours" };
    lignes = await readCombatParticipantsSigned(supabase, { campaignId: params.campaignId, combatId: combat.id });
  }
  const ligne = lignes.find((l) => l.id === params.participantId);
  if (!ligne) return { ok: false, reason: "not_found" };

  const pcEntityIds = new Set((await listCampaignCharacters(supabase, params.campaignId)).filter((c) => c.is_pc).map((c) => c.entity_id));
  const qui = porteurDeLaLigne(ligne, pcEntityIds);
  const effets = await effetsDuCombat(supabase, { campaignId: params.campaignId, combatId: combat.id, participants: lignes, pcEntityIds, callerIsGm });
  const feux = effets.filter((e) => estEnFeu(e) && e.bearer === qui);
  if (feux.length === 0) return { ok: false, reason: "not_burning" };

  const paye = await spendTurnBudgetFor(supabase, { campaignId: params.campaignId, actor: { participantId: ligne.id }, kind: "action", attacksPerAction: 1, callerIsGm, callerId: params.userId });
  const over = paye?.over === true;
  if (paye?.interdit) {
    const phrase = `${ligne.label} ne peut pas éteindre ses flammes (${paye.interdit}).`;
    await journalCombatEvent(supabase, combat, { target: "participant", targetId: ligne.id, before: ligne, after: ligne, note: phrase, actorUserId: params.userId, actor: callerIsGm ? "gm" : "player" });
    return { ok: true, eteint: false, phrase, over };
  }

  // L'effet tombe : le MJ le retire, ou la joueuse, qui n'agit que pour son PJ, porteur de l'effet (RLS `can_edit_entity`).
  for (const f of feux) await deleteFeatureEffect(supabase, f.instanceId);

  const phrase = `${ligne.label} se roule par terre : À terre, les flammes s'éteignent.`;
  await applyResolvedEffects(supabase, {
    campaignId: params.campaignId,
    callerId: params.userId,
    actor: null,
    scene: null,
    spend: null,
    effects: [{ action: "apply_condition", who: qui, key: "prone" }],
    note: phrase,
    fromEventId: null,
    combatId: combat.id,
    participants: lignes,
    ...(callerIsGm ? { gmJournal: true } : { signedWrites: { ownEntityIds: new Set(mine ? [mine] : []) } }),
  });
  return { ok: true, eteint: true, phrase, over };
}
