import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { effectToRow, type ActiveDurableEffect } from "@/src/core/rules/durableEffects";
import { insertFeatureEffect } from "@/src/server/repos/activeEffects";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import { applySignedEngineChange } from "@/src/server/services/engineSigning";

type TypedClient = SupabaseClient<Database>;

/** L'effet qui tient des états, écrit sur son porteur (la fiche d'un PJ, sinon la ligne) : le MJ directement, une joueuse par un changement signé. */
export async function ecrireLaTenue(supabase: TypedClient, p: { campaignId: string; callerIsGm: boolean; ligne: CombatParticipantRow; estPj: boolean; effet: ActiveDurableEffect }): Promise<void> {
  const row = effectToRow(p.effet, p.effet.effectId);
  const entite = p.estPj ? p.ligne.entity_id : null;
  if (p.callerIsGm) {
    await insertFeatureEffect(supabase, { campaignId: p.campaignId, bearer: entite ? { entityId: entite } : { participantId: p.ligne.id }, label: row.label, sourceKey: row.source_key, modifiers: row.modifiers as unknown as Json, duration: row.duration as unknown as Json, payload: row.payload as unknown as Json });
    return;
  }
  await applySignedEngineChange(supabase, {
    campaignId: p.campaignId,
    changes: [{ kind: "effect_add", id: entite ?? p.ligne.id, bearer: entite ? "entity" : "participant", effect: { label: row.label, source_key: row.source_key, modifiers: row.modifiers, duration: row.duration, payload: row.payload as Record<string, unknown> } }],
  });
}
