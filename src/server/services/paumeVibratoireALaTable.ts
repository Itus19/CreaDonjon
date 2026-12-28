import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { ACTIVATION_ACHEVER, EFFET_VIBRATIONS, PAUME_VIBRATOIRE } from "@/src/core/rules/moine";
import { getActiveCombatForCampaign, listCombatParticipants } from "@/src/server/repos/combats";
import { listCampaignCharacters } from "@/src/server/repos/campaigns";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import { readCombatParticipantsSigned } from "@/src/server/services/engineSigning";
import { effetsDuCombat, porteurDeLaLigne } from "@/src/server/services/marquesEtTransferts";
import { activateFeature } from "@/src/server/services/featureActivation";
import { expireFeatureEffects } from "@/src/server/services/effectExpiry";
import { spendTurnBudgetFor } from "@/src/server/services/turnBudgetWrite";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-172 (esquisse 3A) — la Paume vibratoire à la table : tant qu'une créature
 * du combat vibre des coups de ce moine, sa liste montre une rangée « Achever ▸ »
 * (une attaque de l'action Attaque, puis la sauvegarde de Constitution que lance
 * le moteur : 10d12 de force, moitié si réussie) et « Laisser » (les vibrations
 * cessent sans effet). Coût (docs/QUOTAS.md) : à la lecture, le combat, ses
 * lignes, les personnages de la campagne et les effets du combat (quatre
 * lectures), seulement au dépliage d'un moine de la Paume de niveau 17.
 */

export interface Vibration {
  participantId: string;
  label: string;
  effectInstanceId: string;
}

export async function lireVibrations(supabase: TypedClient, p: { ctx: CharacterActionContext; campaignId: string; callerIsGm: boolean }): Promise<Vibration[]> {
  if (!p.ctx.sheet.features.some((f) => f.key === PAUME_VIBRATOIRE)) return [];
  const combat = await getActiveCombatForCampaign(supabase, p.campaignId);
  if (!combat || combat.status !== "running") return [];
  const [lignes, personnages] = await Promise.all([
    p.callerIsGm ? listCombatParticipants(supabase, combat.id) : readCombatParticipantsSigned(supabase, { campaignId: p.campaignId, combatId: combat.id }),
    listCampaignCharacters(supabase, p.campaignId),
  ]);
  const pcEntityIds = new Set(personnages.filter((c) => c.is_pc).map((c) => c.entity_id));
  const effets = await effetsDuCombat(supabase, { campaignId: p.campaignId, combatId: combat.id, participants: lignes, pcEntityIds, callerIsGm: p.callerIsGm });
  return effets.flatMap((e) => {
    if (e.effectId !== EFFET_VIBRATIONS || e.source !== p.ctx.entityId) return [];
    // V4-166 : un personnage porte l'effet sous son entité, une créature sous sa ligne.
    const ligne = lignes.find((l) => porteurDeLaLigne(l, pcEntityIds) === e.bearer);
    return ligne ? [{ participantId: ligne.id, label: ligne.label, effectInstanceId: e.instanceId }] : [];
  });
}

export type FinDesVibrations = { ok: true; faits: string[] } | { ok: false; reason: "not_vibrating" | "refused"; detail?: string };

/** Achever (une attaque, la sauvegarde, puis l'effet tombe) ou laisser (l'effet tombe seul). */
export async function finirLesVibrationsALaTable(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; campaignId: string; callerId: string; callerIsGm: boolean; locale: Locale; participantId: string; achever: boolean },
): Promise<FinDesVibrations> {
  const vibre = (await lireVibrations(supabase, p)).find((v) => v.participantId === p.participantId);
  if (!vibre) return { ok: false, reason: "not_vibrating" };
  const faits: string[] = [];
  if (p.achever) {
    const budget = await spendTurnBudgetFor(supabase, { campaignId: p.campaignId, actor: { entityId: p.ctx.entityId }, kind: "attack", attacksPerAction: p.ctx.sheet.attacksPerAction, callerIsGm: p.callerIsGm, callerId: p.callerId });
    if (budget?.over) faits.push(`${p.ctx.entityName} n'a plus d'attaque ce tour : le MJ tranche.`);
    const r = await activateFeature(supabase, {
      entityId: p.ctx.entityId,
      campaignId: p.campaignId,
      ruleKey: PAUME_VIBRATOIRE,
      activationId: ACTIVATION_ACHEVER,
      variantId: null,
      targetParticipantIds: [vibre.participantId],
      callerId: p.callerId,
      callerIsGm: p.callerIsGm,
      locale: p.locale,
      skipBudget: true,
    });
    if (!r.ok) return { ok: false, reason: "refused", detail: r.reason };
    faits.push(...r.changes);
  }
  await expireFeatureEffects(supabase, {
    campaignId: p.campaignId,
    events: [{ kind: "dismissed", by: p.ctx.entityId, effectInstanceId: vibre.effectInstanceId }],
    callerId: p.callerId,
    callerIsGm: p.callerIsGm,
    ownEntityId: p.ctx.entityId,
  });
  faits.push(`Les vibrations de ${vibre.label} cessent.`);
  return { ok: true, faits };
}
