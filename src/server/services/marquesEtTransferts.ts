import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { effectFromRow, effectToRow, type ActiveDurableEffect, type TransferResult } from "@/src/core/rules/durableEffects";
import { marquesDe } from "@/src/core/rules/situation";
import { deleteFeatureEffect, insertFeatureEffect, listFeatureEffectsForBearers, type ActiveEffectRow } from "@/src/server/repos/activeEffects";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import { applySignedEngineChange, readCombatEffectsForEngine, type EngineChangeLine } from "@/src/server/services/engineSigning";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-107 (B5, D7) — les marques et leur transfert, autour des fonctions pures
 * `marquesDe` et `transfererEffet`.
 *
 * Les effets d'un combat se lisent comme `effectExpiry` : directement pour le
 * MJ, par une demande signée pour un joueur (ADR 0069, 0073). Un PJ porte ses
 * effets par son entité, un monstre par son instance de combat.
 *
 * Coût (QUOTAS) : une lecture des effets du combat, seulement quand une règle
 * de l'assaillant lit une marque (`lisLesMarques`) ou qu'un effet change de
 * porteur ; un transfert ajoute une suppression et une insertion.
 */

function cleDuPorteur(row: ActiveEffectRow): string {
  return row.combat_participant_id ? `participant:${row.combat_participant_id}` : (row.entity_id ?? "");
}

export async function effetsDuCombat(
  supabase: TypedClient,
  p: { campaignId: string; combatId: string; participants: readonly CombatParticipantRow[]; pcEntityIds: ReadonlySet<string>; callerIsGm: boolean },
): Promise<ActiveDurableEffect[]> {
  const rows = p.callerIsGm
    ? await listFeatureEffectsForBearers(supabase, { campaignId: p.campaignId, entityIds: [...p.pcEntityIds], participantIds: p.participants.map((x) => x.id) })
    : await readCombatEffectsForEngine(supabase, { campaignId: p.campaignId, combatId: p.combatId });
  return rows.flatMap((row) => {
    const e = effectFromRow(row, cleDuPorteur(row));
    if (!e) console.error("Effet actif mal formé, ignoré", row.id);
    return e ? [e] : [];
  });
}

/** La clé sous laquelle une ligne de combat porte ses effets : l'entité d'un PJ, sinon `participant:<id>`. */
export function porteurDeLaLigne(row: CombatParticipantRow, pcEntityIds: ReadonlySet<string>): string {
  return row.entity_id && pcEntityIds.has(row.entity_id) ? row.entity_id : `participant:${row.id}`;
}

/** Les marques que `sourceEntityId` a posées sur la cible : les `id` de fiche, et la situation `target_marked_by_self`. */
export function marquesSurLaCible(effets: readonly ActiveDurableEffect[], cible: CombatParticipantRow, sourceEntityId: string, pcEntityIds: ReadonlySet<string>) {
  const porteur = porteurDeLaLigne(cible, pcEntityIds);
  return marquesDe(effets.filter((e) => e.bearer === porteur), sourceEntityId);
}

/** Un porteur est tombé : 0 PV ou moins sur sa ligne de combat, ou absent du combat (retiré, mort). */
export function porteurTombe(participants: readonly CombatParticipantRow[], pcEntityIds: ReadonlySet<string>) {
  return (bearer: string): boolean => {
    const ligne = participants.find((x) => porteurDeLaLigne(x, pcEntityIds) === bearer);
    return !ligne || (ligne.hp_current !== null && ligne.hp_current <= 0);
  };
}

/**
 * Déplace la ligne : l'ancienne est retirée, la nouvelle posée sur le nouveau
 * porteur avec le même temps restant. Le MJ écrit directement ; un joueur écrit
 * ce qui le porte lui-même, et le reste par changement signé.
 */
export async function ecrireLeTransfert(
  supabase: TypedClient,
  p: { campaignId: string; transfert: Extract<TransferResult, { ok: true }>; ruleKey: string; participants: readonly CombatParticipantRow[]; callerIsGm: boolean; ownEntityId: string },
): Promise<void> {
  const { moved, from } = p.transfert;
  const signes: EngineChangeLine[] = [];
  // Relu d'une ligne, l'identifiant d'instance est celui de la ligne.
  const ancienneLigne = p.transfert.fromInstanceId;
  if (p.callerIsGm || from === p.ownEntityId) await deleteFeatureEffect(supabase, ancienneLigne);
  else signes.push({ kind: "effect_remove", id: ancienneLigne });
  const ligne = effectToRow(moved, p.ruleKey);
  const versPj = !moved.bearer.startsWith("participant:");
  const porteur = versPj ? { entityId: moved.bearer } : { participantId: moved.bearer.slice("participant:".length) };
  if (p.callerIsGm || moved.bearer === p.ownEntityId) {
    await insertFeatureEffect(supabase, {
      campaignId: p.campaignId,
      bearer: porteur,
      label: ligne.label,
      sourceKey: ligne.source_key,
      modifiers: ligne.modifiers as unknown as Json,
      duration: ligne.duration as unknown as Json,
      payload: ligne.payload as unknown as Json,
    });
  } else {
    signes.push({
      kind: "effect_add",
      id: versPj ? moved.bearer : moved.bearer.slice("participant:".length),
      bearer: versPj ? "entity" : "participant",
      effect: { label: ligne.label, source_key: ligne.source_key, modifiers: ligne.modifiers, duration: ligne.duration, payload: ligne.payload },
    });
  }
  if (signes.length > 0) await applySignedEngineChange(supabase, { campaignId: p.campaignId, changes: signes });
}
