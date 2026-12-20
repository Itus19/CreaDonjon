import "server-only";
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { insertSaveRequest } from "@/src/server/repos/saveRequests";
import { applySignedEngineChange } from "@/src/server/services/engineSigning";
import type { DemandeDeZone } from "@/src/server/services/sortDeZoneALaTable";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-144 — ouvrir les demandes de sauvegarde des PJ pris dans une zone :
 * par un changement signé pour une joueuse (ADR 0099), directement pour le
 * MJ. Sorti du jet ciblé (V4-118) pour que « Infliger » une réserve de
 * dégâts ouvre celles des PJ, chacune avec sa part. Rend l'identifiant de la
 * première demande.
 */
export async function ouvrirDemandesDeZone(
  supabase: TypedClient,
  p: {
    campaignId: string;
    combatId: string;
    joueur: boolean;
    originRollId: string | null;
    demandes: readonly DemandeDeZone[];
    /** Les PJ de la campagne (`listCampaignCharacters`), pour le compte qui répond ; lus par l'appelant. */
    personnages: readonly { entity_id: string; user_id: string | null }[];
  },
): Promise<string | null> {
  if (p.demandes.length === 0) return null;
  if (p.joueur) {
    const lignes = p.demandes.map((d) => ({ id: randomUUID(), d }));
    await applySignedEngineChange(supabase, {
      campaignId: p.campaignId,
      changes: lignes.map(({ id, d }) => ({
        kind: "save_request" as const,
        id,
        request: { combat_id: p.combatId, target_id: d.cible.id, label: d.label, ability: d.ability, dc: d.dc, effect: d.effect as unknown as Record<string, unknown>, origin_roll_id: p.originRollId },
      })),
    });
    return lignes[0]?.id ?? null;
  }
  let premiere: string | null = null;
  for (const d of p.demandes) {
    const request = await insertSaveRequest(supabase, {
      campaignId: p.campaignId,
      combatId: p.combatId,
      originRollId: p.originRollId,
      targetKind: "participant",
      targetId: d.cible.id,
      targetEntityId: d.cible.entity_id,
      targetUserId: d.cible.entity_id ? (p.personnages.find((c) => c.entity_id === d.cible.entity_id)?.user_id ?? null) : null,
      label: d.label,
      ability: d.ability,
      dc: d.dc,
      effect: d.effect as unknown as Json,
    });
    premiere ??= request.id;
  }
  return premiere;
}
