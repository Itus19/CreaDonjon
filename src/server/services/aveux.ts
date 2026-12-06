import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { jugerAveu, type RefusAveu } from "@/src/core/psyche/aveux";
import { zPersonalityBlockData } from "@/src/core/schemas/blocks/personality";
import { insertAiProposal } from "@/src/server/repos/aiProposals";
import { listBlocksByTypesForEntities } from "@/src/server/repos/blocks";
import { listFacetDiscoveries } from "@/src/server/repos/entityFacetDiscoveries";
import { revealFacets } from "@/src/server/services/facetDiscoveries";
import { isWorldAdmin } from "@/src/server/services/permissions";

type TypedClient = SupabaseClient<Database>;

export type RefusAveuServeur = RefusAveu | "forbidden" | "absent";

/**
 * V3.2-154 (règle 9) — Un présent confie une aspiration, une ligne ou une
 * limite, citée par la narration avec le repère que les secrets du MJ lui
 * donnaient (`npc_confide`).
 *
 * Le moteur juge (`jugerAveu`) : un PNJ réel de la scène, un repère de SA
 * fiche, encore inconnu. Accepté, l'élément devient une facette découverte,
 * liée au tour (« Annuler ce tour » la retire, avec la proposition). Toute
 * décision est consignée dans `ai_proposals` (`set_discovery`) : appliquée,
 * ou refusée avec sa raison, et le refus part aussi dans les journaux du
 * serveur. Réservé au MJ du monde (en solo, la personne qui joue), seul à
 * lire le bloc `personality`.
 *
 * Coût : le bloc `personality` et les facettes du PNJ (deux lectures), puis
 * une écriture pour un refus, deux ou trois pour un aveu accepté.
 */
export async function appliquerAveu(
  supabase: TypedClient,
  params: { worldId: string; campaignId: string; sessionEventId: string; callerId: string; npcId: string; repere: string; presentIds: readonly string[] }
): Promise<{ ok: true; facette: string } | { ok: false; raison: RefusAveuServeur }> {
  if (!(await isWorldAdmin(supabase, { worldId: params.worldId, userId: params.callerId }))) return { ok: false, raison: "forbidden" };
  const commun = { worldId: params.worldId, campaignId: params.campaignId, sessionEventId: params.sessionEventId, kind: "set_discovery" as const, targetEntityId: params.npcId };
  const rejeter = async (raison: RefusAveuServeur) => {
    console.warn(`Aveu refusé par le moteur (${raison}) : ${params.npcId} « ${params.repere} »`);
    await insertAiProposal(supabase, { ...commun, payload: { aveu: params.repere } as Json, status: "rejected", validationErrors: { raison } as Json });
    return { ok: false as const, raison };
  };
  if (!params.presentIds.includes(params.npcId)) return rejeter("absent");

  const [blocs, facettes] = await Promise.all([
    listBlocksByTypesForEntities(supabase, [params.npcId], ["personality"]),
    listFacetDiscoveries(supabase, { campaignId: params.campaignId, entityIds: [params.npcId], userId: null }),
  ]);
  const fiche = blocs[0] ? zPersonalityBlockData.safeParse(blocs[0].data) : null;
  const verdict = jugerAveu({ repere: params.repere, personality: fiche?.success ? fiche.data : null, known: facettes.get(params.npcId) ?? new Set<string>() });
  if (!verdict.ok) return rejeter(verdict.raison);

  await insertAiProposal(supabase, {
    ...commun,
    payload: { aveu: verdict.facette } as Json,
    status: "applied",
    autoApplied: true,
    appliedAt: new Date().toISOString(),
  });
  await revealFacets(supabase, { campaignId: params.campaignId, entityId: params.npcId, facets: [verdict.facette], userId: null, sourceEventId: params.sessionEventId });
  return { ok: true, facette: verdict.facette };
}
