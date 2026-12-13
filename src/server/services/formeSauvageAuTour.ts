import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { EFFETS_QUI_TOMBENT_SI_NEUTRALISE, formeSauvageInterrompue } from "@/src/core/rules/druide";
import { DEFENSE_SUPERIEURE, EFFET_DEFENSE_SUPERIEURE } from "@/src/core/rules/moine";
import { listFeatureEffectsForBearers } from "@/src/server/repos/activeEffects";
import { getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { expireFeatureEffects } from "@/src/server/services/effectExpiry";

type TypedClient = SupabaseClient<Database>;

/** V4-172 : la Défense supérieure du moine tombe elle aussi sous Neutralisé, à 0 PV ou mort. */
const FINS_SOUS_NEUTRALISE = [...EFFETS_QUI_TOMBENT_SI_NEUTRALISE, { ruleKey: DEFENSE_SUPERIEURE, effectId: EFFET_DEFENSE_SUPERIEURE, fin: "est neutralisé : la Défense supérieure prend fin" }];

/**
 * V4-167 (ADR 0164) — la Forme sauvage tombe quand le druide est Neutralisé
 * (ou sous un état qui l'implique), à 0 PV, ou mort ; le Sanctuaire de dame
 * Nature aussi (« si vous subissez l'état Neutralisé ou mourez »), et son Cube
 * quitte le plan avec lui. Vérifié à chaque bascule
 * de tour (table) et après le tour des PNJ (solo), pour les personnages nommés :
 * un coup qui fait tomber un druide ne passe pas par un seul chemin.
 *
 * Coût : les effets des personnages nommés (une lecture) ; pour chaque druide
 * sous forme seulement, son état de jeu, puis l'expiration (une écriture).
 * Rend les phrases du journal.
 */
export async function formesSauvagesInterrompues(
  supabase: TypedClient,
  p: { campaignId: string; entityIds: readonly string[]; callerId: string; callerIsGm: boolean; noms?: ReadonlyMap<string, string> },
): Promise<string[]> {
  if (p.entityIds.length === 0) return [];
  const rows = await listFeatureEffectsForBearers(supabase, { campaignId: p.campaignId, entityIds: p.entityIds, participantIds: [] });
  const regleDe = (r: (typeof rows)[number]) =>
    FINS_SOUS_NEUTRALISE.find((x) => x.ruleKey === r.source_key && (r.payload as { effectId?: unknown } | null)?.effectId === x.effectId);
  const formes = rows.filter((r) => r.entity_id && regleDe(r));
  const phrases: string[] = [];
  for (const forme of formes) {
    const entityId = forme.entity_id!;
    const etat = await getEntityRuntimeState(supabase, entityId, p.campaignId);
    if (!formeSauvageInterrompue({ conditions: etat.conditions, mort: etat.hp.current <= 0 })) continue;
    await expireFeatureEffects(supabase, {
      campaignId: p.campaignId,
      events: [{ kind: "dismissed", by: entityId, effectInstanceId: forme.id }],
      callerId: p.callerId,
      callerIsGm: p.callerIsGm,
      onlyBearer: entityId,
      ownEntityId: entityId,
    });
    phrases.push(`${p.noms?.get(entityId) ?? "Le druide"} ${regleDe(forme)!.fin}.`);
  }
  return phrases;
}
