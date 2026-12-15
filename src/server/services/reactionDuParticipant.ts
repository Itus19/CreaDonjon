import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import type { SceneState } from "@/src/core/rules/scene";
import { empecheDAgir } from "@/src/core/rules/npcRolls";
import type { DefinitionsDEtats } from "@/src/core/rules/etats";
import { estRalentiParSouffle } from "@/src/core/rules/declencheursDeMonstre";
import { recordUse, turnStamp, turnUsageOf, type TurnUsage } from "@/src/core/rules/rollWindow";
import { updateCombatParticipant, type CombatParticipantRow, type CombatRow } from "@/src/server/repos/combats";
import { journalCombatEvent } from "@/src/server/services/combats";
import { finirApresUneAction } from "@/src/server/services/effectExpiry";

type TypedClient = SupabaseClient<Database>;

export const usageDe = (p: CombatParticipantRow): TurnUsage => turnUsageOf(p.turn_usage);

const conditionsDe = (p: CombatParticipantRow): string[] => (Array.isArray(p.conditions) ? p.conditions.filter((c): c is string => typeof c === "string") : []);

/**
 * Sa réaction est dépensée : la date du round sur sa ligne (`reaction_at`, ADR 0075). Une écriture, et une ligne
 * de journal du combat avec la ligne d'avant : « Annuler ce tour » rend la réaction (V4-65).
 */
export async function depenserReaction(supabase: TypedClient, p: CombatParticipantRow, combat: CombatRow, callerId: string): Promise<void> {
  const usage = recordUse(usageDe(p), { key: null, reaction: true, stamp: turnStamp(combat.round, combat.turn_index) });
  await updateCombatParticipant(supabase, p.id, { turnUsage: usage as unknown as Json });
  await journalCombatEvent(supabase, combat, {
    target: "participant",
    targetId: p.id,
    before: p,
    after: { ...p, turn_usage: usage },
    note: `${p.label} : réaction dépensée`,
    actorUserId: callerId,
    actor: "player",
    restoreTurnUsage: true,
  });
  // V4-133 (ADR 0161) : jouer sa Réaction fait tomber ce qui finit quand on entreprend une action (écriture directe : MJ ou solo).
  await finirApresUneAction(supabase, { campaignId: combat.campaign_id, callerId, callerIsGm: true, ligne: p });
}

/** Peut-il réagir ? Debout, ni Neutralisé, ni en fuite, ni rendu (ADR 0122). V4-124 : `definitions`, les états du ruleset (leur fiche). */
export function peutReagir(p: CombatParticipantRow, scene: SceneState | null, definitions?: DefinitionsDEtats): boolean {
  if ((p.hp_current ?? 0) <= 0 || empecheDAgir(conditionsDe(p), [], definitions) !== null) return false;
  // V4-184 : sous un Souffle de lenteur, pas de réaction.
  if (estRalentiParSouffle(conditionsDe(p))) return false;
  const esprit = p.entity_id && scene?.combatMinds ? scene.combatMinds.esprits[p.entity_id] : undefined;
  return !esprit || esprit.etat === "combat";
}
