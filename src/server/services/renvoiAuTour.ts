import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { CONDUIT_DU_CLERC, EFFET_RENVOYEE, renvoiInterrompu } from "@/src/core/rules/clerc";
import { listFeatureEffectsForBearers } from "@/src/server/repos/activeEffects";
import { getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { expireFeatureEffects } from "@/src/server/services/effectExpiry";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-171 — le Renvoi des morts-vivants prend fin quand le clerc qui l'a lancé
 * est Neutralisé (ou sous un état qui l'implique), tombe à 0 PV ou meurt.
 * Même chemin que la fin de la Forme sauvage (`formeSauvageAuTour.ts`) :
 * vérifié à chaque bascule de tour (table) et après le tour des PNJ (solo).
 *
 * Seule une source qui est une entité (un PJ) est suivie : un PNJ clerc n'a
 * pas d'état de jeu lisible ici.
 *
 * Coût : les effets des participants du combat (une lecture) ; pour chaque
 * clerc qui a renvoyé quelque chose seulement, son état de jeu, puis
 * l'expiration (une écriture). Rend les phrases du journal.
 */
export async function renvoisInterrompus(
  supabase: TypedClient,
  p: { campaignId: string; participantIds: readonly string[]; callerId: string; callerIsGm: boolean; noms?: ReadonlyMap<string, string> },
): Promise<string[]> {
  if (p.participantIds.length === 0) return [];
  const rows = await listFeatureEffectsForBearers(supabase, { campaignId: p.campaignId, entityIds: [], participantIds: p.participantIds });
  const parSource = new Map<string, string[]>();
  for (const r of rows) {
    const payload = r.payload as { effectId?: unknown; source?: unknown } | null;
    if (r.source_key !== CONDUIT_DU_CLERC || payload?.effectId !== EFFET_RENVOYEE || typeof payload.source !== "string") continue;
    if (payload.source.startsWith("participant:")) continue;
    parSource.set(payload.source, [...(parSource.get(payload.source) ?? []), r.id]);
  }
  const phrases: string[] = [];
  for (const [source, instances] of parSource) {
    const etat = await getEntityRuntimeState(supabase, source, p.campaignId);
    if (!renvoiInterrompu({ conditions: etat.conditions, mort: etat.hp.current <= 0 })) continue;
    await expireFeatureEffects(supabase, {
      campaignId: p.campaignId,
      events: instances.map((id) => ({ kind: "dismissed" as const, by: source, effectInstanceId: id })),
      callerId: p.callerId,
      callerIsGm: p.callerIsGm,
    });
    phrases.push(`${p.noms?.get(source) ?? "Le clerc"} ne tient plus son Renvoi : les morts-vivants renvoyés se ressaisissent.`);
  }
  return phrases;
}
