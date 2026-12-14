import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { effectFromRow, effectToRow } from "@/src/core/rules/durableEffects";
import type { Point } from "@/src/core/rules/geometry";
import { tournerLeFaisceau } from "@/src/core/rules/lumieres";
import { angleVers } from "@/src/core/rules/zones";
import { listFeatureEffectsForEntity, updateFeatureEffect } from "@/src/server/repos/activeEffects";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-187 (esquisse A, solo) — la lanterne sourde suit le pas du personnage :
 * après un déplacement sur le plan, son cône regarde dans le sens de la
 * marche, tant que la phrase ne l'a pas tournée ailleurs. Feuille sans
 * dépendance vers le plan de la pièce (aucun cycle d'imports).
 *
 * Coût (QUOTAS) : une lecture des effets du personnage par pas ; une
 * écriture seulement s'il porte une lanterne sourde allumée.
 */
export async function lanterneSuitLePas(supabase: TypedClient, p: { campaignId: string; entityId: string; de: Point; a: Point }): Promise<void> {
  const angle = angleVers(p.de, p.a);
  if (angle === null) return;
  for (const row of await listFeatureEffectsForEntity(supabase, p.entityId, p.campaignId)) {
    const e = effectFromRow(row, p.entityId);
    if (!e?.faisceau) continue;
    const tournee = tournerLeFaisceau(e, angle);
    if (tournee.faisceau?.vers === e.faisceau.vers) continue;
    await updateFeatureEffect(supabase, e.instanceId, { payload: effectToRow(tournee, e.ruleKey ?? e.effectId).payload as unknown as Json });
  }
}
