import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { effectFromRow } from "@/src/core/rules/durableEffects";
import { malusDuRetourDUnPnj } from "@/src/core/rules/relever";
import { listFeatureEffectsForBearers } from "@/src/server/repos/activeEffects";
import { getSceneState } from "@/src/server/repos/sceneStates";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-175 (limite comblée) — le malus du retour d'entre les morts que porte un PNJ (sa fiche ou sa ligne de
 * combat), au moment de son jet : un nombre négatif à ajouter, 0 sans effet. Un personnage le lit sur sa fiche
 * (`activeEffectsForSheet`) et le baisse par ses repos longs ; un PNJ, qui ne prend pas de repos joué, perd un
 * point par jour de jeu entier (`malusDuRetourDUnPnj`).
 *
 * Coût (docs/QUOTAS.md) : une lecture des effets du porteur ; l'heure de la scène n'est lue que si un tel effet
 * existe (rare : Rappel à la vie, Résurrection).
 */
export async function malusDuRetourDuPnj(supabase: TypedClient, p: { campaignId: string; entityId?: string | null; participantId?: string | null }): Promise<number> {
  const rows = await listFeatureEffectsForBearers(supabase, {
    campaignId: p.campaignId,
    entityIds: p.entityId ? [p.entityId] : [],
    participantIds: p.participantId ? [p.participantId] : [],
  });
  const retours = rows.flatMap((r) => {
    const e = effectFromRow(r, r.combat_participant_id ? `participant:${r.combat_participant_id}` : (r.entity_id ?? ""));
    return e?.malusDuRetour !== undefined ? [e] : [];
  });
  if (retours.length === 0) return 0;
  const maintenant = (await getSceneState(supabase, p.campaignId))?.time ?? null;
  return -retours.reduce((n, e) => n + malusDuRetourDUnPnj(e.malusDuRetour!, e.revenuA, maintenant), 0);
}
