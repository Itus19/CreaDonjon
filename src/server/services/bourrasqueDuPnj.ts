import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import type { Point } from "@/src/core/rules/geometry";
import { planActivation } from "@/src/core/rules/activation";
import { effectToRow } from "@/src/core/rules/durableEffects";
import { zActivationBlockData } from "@/src/core/schemas/rule-blocks/playable";
import { insertFeatureEffect } from "@/src/server/repos/activeEffects";
import { getCampaignById } from "@/src/server/repos/campaigns";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import { resolveEntryBlocksInRuleset } from "@/src/server/services/rules";
import { dirigerLeVent } from "@/src/server/services/dirigerLeVent";
import { serverRng } from "@/src/server/services/rng";

type TypedClient = SupabaseClient<Database>;

export const CLE_BOURRASQUE = "gust-of-wind";

/**
 * V4-187 — en solo, un PNJ lance Bourrasque (son action) : l'effet qui dure
 * est posé sur sa ligne (concentration), puis le vent est dirigé vers `vers`
 * comme celui du personnage (`dirigerLeVent`, `solo`) : qui est dans la ligne
 * sauvegarde et peut être repoussé, les gaz se dispersent, les flammes nues
 * s'éteignent (la torche du personnage comprise). `null` : la fiche du sort
 * n'est pas jouable dans ce monde, rien n'est lancé.
 *
 * Coût (QUOTAS) : la fiche du sort et la campagne (deux lectures), une
 * écriture de l'effet, puis le geste de `dirigerLeVent`.
 */
export async function lancerBourrasqueDuPnj(
  supabase: TypedClient,
  p: { campaignId: string; combatId: string; callerId: string; pnj: CombatParticipantRow; vers: Point; dd: number; round: number },
): Promise<string[] | null> {
  const partie = await getCampaignById(supabase, p.campaignId);
  if (!partie) return null;
  const blocs = await resolveEntryBlocksInRuleset(supabase, partie.ruleset_id, CLE_BOURRASQUE);
  const bloc = zActivationBlockData.safeParse(blocs?.blocksByType.get("activation"));
  if (!bloc.success) return null;
  const lanceur = `participant:${p.pnj.id}`;
  const plan = planActivation({
    block: bloc.data,
    activationId: CLE_BOURRASQUE,
    actorId: lanceur,
    targetIds: [lanceur],
    resources: [],
    used: {},
    budget: null,
    currentTurn: lanceur,
    round: p.round,
    slotLevel: 2,
    ctx: { actors: { [lanceur]: { conditions: [], features: [], numbers: { spell_save_dc: p.dd, level: 3 } } } },
    rng: serverRng,
  });
  const effet = plan.ok ? plan.plan.applied.find((e) => e.zone?.aimed) : undefined;
  if (!effet) return null;
  const row = effectToRow({ ...effet, bearer: lanceur, source: lanceur }, CLE_BOURRASQUE);
  const ecrit = await insertFeatureEffect(supabase, {
    campaignId: p.campaignId,
    bearer: { participantId: p.pnj.id },
    label: row.label,
    sourceKey: row.source_key,
    modifiers: row.modifiers as unknown as Json,
    duration: row.duration as unknown as Json,
    payload: row.payload as unknown as Json,
  });
  const r = await dirigerLeVent(supabase, { campaignId: p.campaignId, combatId: p.combatId, userId: p.callerId, zoneId: ecrit.id, vers: p.vers, solo: true });
  return r.ok ? r.phrases : [`${effet.label} part de ${p.pnj.label}, mais ne se dirige pas sur le plan (${r.reason}).`];
}
