import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import type { ResolvedEffect } from "@/src/core/rules/triggers";
import { reactionAvailable, recordUse, turnStamp, turnUsageOf } from "@/src/core/rules/rollWindow";
import { releverParSaReaction } from "@/src/core/rules/motsDePouvoir";
import { updateCombatParticipant, type CombatParticipantRow, type CombatRow } from "@/src/server/repos/combats";
import { orderParticipants } from "@/src/server/services/combatOrder";
import { applySignedEngineChange } from "@/src/server/services/engineSigning";
import { listFeatureEffectsForBearers } from "@/src/server/repos/activeEffects";
import { effectFromRow } from "@/src/core/rules/durableEffects";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-151 — les effets `remove_condition` marqués `reaction` (Mot de pouvoir guérisseur : se relever d'À terre)
 * tranchés sur les lignes du combat : la cible à terre dont la Réaction est libre se relève et la dépense (son
 * compte de tour daté, ADR 0075) ; Réaction déjà dépensée, elle reste à terre ; debout, rien. Hors combat, ou sans
 * ligne, l'effet passe tel quel. Les autres effets ne changent pas.
 *
 * `callerIsGm` faux : le compte de tour s'écrit par la voie signée (ADR 0041), comme toute réaction d'une joueuse.
 * Coût : une écriture par créature relevée.
 */
export async function trancherLesRelevers(
  supabase: TypedClient,
  p: {
    campaignId: string;
    combat: Pick<CombatRow, "round" | "turn_index" | "status"> | null;
    lignes: readonly CombatParticipantRow[];
    effets: readonly ResolvedEffect[];
    ligneDe: (who: string) => CombatParticipantRow | undefined;
    callerIsGm: boolean;
  },
): Promise<{ effets: ResolvedEffect[]; faits: string[] }> {
  const effets: ResolvedEffect[] = [];
  const faits: string[] = [];
  const enCombat = p.combat !== null && p.combat.status === "running";
  const ordre = enCombat ? orderParticipants(p.lignes) : [];
  for (const e of p.effets) {
    if (e.action !== "remove_condition" || !e.reaction) {
      effets.push(e);
      continue;
    }
    const { reaction: _r, ...sansReaction } = e;
    void _r;
    const ligne = p.ligneDe(e.who);
    if (!enCombat || !ligne) {
      effets.push(sansReaction);
      continue;
    }
    const etats = Array.isArray(ligne.conditions) ? ligne.conditions.filter((c): c is string => typeof c === "string") : [];
    const stamp = turnStamp(p.combat!.round, p.combat!.turn_index);
    const usage = turnUsageOf(ligne.turn_usage);
    const own = Math.max(0, ordre.findIndex((o) => o.id === ligne.id));
    const issue = releverParSaReaction({ aLEtat: etats.includes(e.key), reactionLibre: reactionAvailable(usage, stamp, own) });
    if (issue === "rien") continue;
    if (issue === "reste") {
      faits.push(`${ligne.label} reste à terre : sa Réaction est déjà dépensée.`);
      continue;
    }
    // V4-195 (Fou rire) : un effet qui interdit de se relever par ses propres moyens (`no_stand_up`) : elle reste à terre.
    // Coût (QUOTAS) : une lecture des effets de la ligne, seulement pour une créature à terre qui se relèverait.
    if (e.key === "prone") {
      const lus = await listFeatureEffectsForBearers(supabase, { campaignId: p.campaignId, entityIds: ligne.entity_id ? [ligne.entity_id] : [], participantIds: [ligne.id] });
      const tenue = lus.find((r) => {
        const x = effectFromRow(r, r.entity_id ?? `participant:${ligne.id}`);
        return x?.restrictions?.includes("no_stand_up");
      });
      if (tenue) {
        faits.push(`${ligne.label} reste à terre : ${tenue.label} l'empêche de se relever par ses propres moyens.`);
        continue;
      }
    }
    effets.push(sansReaction);
    const suite = recordUse(usage, { key: null, reaction: true, stamp });
    if (p.callerIsGm) await updateCombatParticipant(supabase, ligne.id, { turnUsage: suite as unknown as Json });
    else await applySignedEngineChange(supabase, { campaignId: p.campaignId, changes: [{ kind: "turn_usage", id: ligne.id, turn_usage: suite }] });
    faits.push(`${ligne.label} se relève en dépensant sa Réaction.`);
  }
  return { effets, faits };
}
