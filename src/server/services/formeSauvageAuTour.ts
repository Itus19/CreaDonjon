import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { EFFET_FORME_SAUVAGE, FORME_SAUVAGE, formeSauvageInterrompue } from "@/src/core/rules/druide";
import { DEFENSE_SUPERIEURE, EFFET_DEFENSE_SUPERIEURE } from "@/src/core/rules/moine";
import { listFeatureEffectsForBearers } from "@/src/server/repos/activeEffects";
import { getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { expireFeatureEffects } from "@/src/server/services/effectExpiry";

type TypedClient = SupabaseClient<Database>;

/**
 * Les effets qui durent et tombent sous Neutralisé (ou un état qui l'implique), à 0 PV ou mort :
 * la Forme sauvage (V4-167), la Défense supérieure du moine (V4-172).
 */
const FINS_SOUS_NEUTRALISE: readonly { source: string; effect: string; phrase: (nom: string | undefined) => string }[] = [
  { source: FORME_SAUVAGE, effect: EFFET_FORME_SAUVAGE, phrase: (nom) => `${nom ?? "Le druide"} reprend sa forme : la Forme sauvage prend fin.` },
  { source: DEFENSE_SUPERIEURE, effect: EFFET_DEFENSE_SUPERIEURE, phrase: (nom) => `${nom ?? "Le moine"} est neutralisé : la Défense supérieure prend fin.` },
];

/**
 * V4-167 (ADR 0164) — la Forme sauvage (et, V4-172, la Défense supérieure du moine) tombe quand son porteur est Neutralisé
 * (ou sous un état qui l'implique), à 0 PV, ou mort. Vérifié à chaque bascule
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
  const finDe = (r: (typeof rows)[number]) => FINS_SOUS_NEUTRALISE.find((f) => r.source_key === f.source && (r.payload as { effectId?: unknown } | null)?.effectId === f.effect);
  const formes = rows.filter((r) => r.entity_id && finDe(r));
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
    phrases.push(finDe(forme)!.phrase(p.noms?.get(entityId)));
  }
  return phrases;
}
