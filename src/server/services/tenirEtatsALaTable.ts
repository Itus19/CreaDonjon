import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { effectToRow, type ActiveDurableEffect } from "@/src/core/rules/durableEffects";
import type { TenueDEtat } from "@/src/core/rules/saveRequest";
import { insertFeatureEffect } from "@/src/server/repos/activeEffects";
import { applySignedEngineChange } from "@/src/server/services/engineSigning";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-144 — l'état qu'un sort de PJ impose à la table, tenu par un effet qui dure (ADR 0073), comme en
 * solo (`holdByConcentration`) et pour un monstre (V4-127) : rompre la concentration du lanceur l'emporte,
 * et la sauvegarde répétée se joue à la bascule de tour. L'exécuteur l'a déjà construit
 * (`runEffectList` → `applied`) ; ce module l'écrit.
 */

/** La ligne d'un effet posé par l'exécuteur, sans son porteur : elle se pose sur une cible ou part dans une demande de sauvegarde. */
export function tenueDe(effet: ActiveDurableEffect, sourceKey: string): TenueDEtat {
  const row = effectToRow(effet, sourceKey);
  return { label: row.label, source_key: row.source_key, modifiers: row.modifiers, duration: row.duration, payload: row.payload as Record<string, unknown> };
}

/** Pose les effets sur des lignes du combat : directement pour le MJ, par un changement signé pour une joueuse. */
export async function poserTenues(supabase: TypedClient, p: { campaignId: string; callerIsGm: boolean; tenues: readonly { participantId: string; tenue: TenueDEtat }[] }): Promise<void> {
  if (p.tenues.length === 0) return;
  if (p.callerIsGm) {
    for (const { participantId, tenue } of p.tenues) {
      await insertFeatureEffect(supabase, {
        campaignId: p.campaignId,
        bearer: { participantId },
        label: tenue.label,
        sourceKey: tenue.source_key,
        modifiers: tenue.modifiers as unknown as Json,
        duration: tenue.duration as unknown as Json,
        payload: tenue.payload as unknown as Json,
      });
    }
    return;
  }
  await applySignedEngineChange(supabase, {
    campaignId: p.campaignId,
    changes: p.tenues.map(({ participantId, tenue }) => ({ kind: "effect_add" as const, id: participantId, bearer: "participant" as const, effect: tenue })),
  });
}
