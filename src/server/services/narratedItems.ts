import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { jugerObjetVu } from "@/src/core/rules/narratedItem";
import { zInventoryBlockData } from "@/src/core/schemas/blocks/inventory";
import { listBlocksByTypesForEntities } from "@/src/server/repos/blocks";
import { insertAiProposal } from "@/src/server/repos/aiProposals";
import { updateBlockContent } from "@/src/server/services/blocks";
import { revealFacets } from "@/src/server/services/facetDiscoveries";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { getWorldDefaultRulesetId } from "@/src/server/repos/worlds";
import { resolveRuleNames } from "@/src/server/services/referenceChips";

type TypedClient = SupabaseClient<Database>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type AddNarratedItemOutcome =
  | { ok: true; itemId: string; added: boolean }
  | { ok: false; reason: "forbidden" | "no_inventory" | "refused" | "conflict" };

/**
 * V3.2-54 — Un objet ordinaire que la narration a montré chez un PNJ
 * (`npc_item`) entre dans son inventaire, si le moteur l'accepte
 * (`itemFromNarration` : pas de doublon, jamais une arme, une armure ni un
 * objet caché). Il est découvert pour toute la table, comme ce que le PNJ
 * porte (V3.2-48).
 *
 * Règle 9 : une ligne `ai_proposals` `update_block`, appliquée d'office
 * (ADR 0114). Réservé au MJ du monde, seul à écrire le bloc `gm`. Une
 * esquisse (pas encore de fiche) n'a pas d'inventaire : rien à faire.
 *
 * V3.2-64 : l'objet est d'abord confronté à la fiche (`jugerObjetVu`). Déjà
 * là et visible, il est découvert sans rien réécrire (`added: false`) ; caché,
 * ou arme absente de la fiche, il est refusé, et le refus est journalisé
 * (`ai_proposals` `rejected`, jamais montré à la personne qui joue : un refus
 * « caché » trahirait l'objet).
 *
 * Coût : une lecture du bloc, et une résolution des noms de règle si
 * l'inventaire en a ; puis une écriture et une facette au plus, ou un refus.
 */
export async function addNarratedItem(
  supabase: TypedClient,
  params: { worldId: string; campaignId: string; sessionEventId: string; entityId: string; name: string; callerId: string }
): Promise<AddNarratedItemOutcome> {
  // Une esquisse ou une personne calculée n'a pas encore de fiche : son identifiant n'est pas celui d'une entité.
  if (!UUID.test(params.entityId)) return { ok: false, reason: "no_inventory" };
  if (!(await isWorldAdmin(supabase, { worldId: params.worldId, userId: params.callerId }))) return { ok: false, reason: "forbidden" };
  const [block] = await listBlocksByTypesForEntities(supabase, [params.entityId], ["inventory"]);
  const parsed = block ? zInventoryBlockData.safeParse(block.data) : null;
  if (!block || !parsed?.success) return { ok: false, reason: "no_inventory" };

  const regles = parsed.data.items.flatMap((i) => ("ref" in i && i.ref.kind === "rule" ? [{ id: i.id, key: i.ref.key }] : []));
  const rulesetId = regles.length > 0 ? await getWorldDefaultRulesetId(supabase, params.worldId) : null;
  const noms = rulesetId ? await resolveRuleNames(supabase, rulesetId, "fr", regles.map((r) => r.key)) : new Map<string, string>();
  const nomsParId = Object.fromEntries(regles.flatMap((r) => (noms.has(r.key) ? [[r.id, noms.get(r.key)!]] : [])));

  const jugement = jugerObjetVu(params.name, parsed.data, nomsParId);
  if (jugement.verdict === "refuse") {
    await insertAiProposal(supabase, {
      worldId: params.worldId,
      campaignId: params.campaignId,
      sessionEventId: params.sessionEventId,
      kind: "update_block",
      targetEntityId: params.entityId,
      payload: { blockId: block.id, npc_item: { name: params.name } } as unknown as Json,
      status: "rejected",
      validationErrors: { raison: jugement.raison } as Json,
    });
    return { ok: false, reason: "refused" };
  }
  if (jugement.verdict === "revele") {
    await revealFacets(supabase, { campaignId: params.campaignId, entityId: params.entityId, facets: [`item:${jugement.itemId}`], userId: null, sourceEventId: params.sessionEventId });
    return { ok: true, itemId: jugement.itemId, added: false };
  }
  const item = jugement.item;

  const saved = await updateBlockContent(supabase, {
    id: block.id,
    expectedVersion: block.version,
    display: block.display,
    data: { ...parsed.data, items: [...parsed.data.items, item] },
    visibilityLevel: block.visibility_level,
    visibilityScopeId: block.visibility_scope_id,
    changedBy: params.callerId,
    changeSource: "ai",
  });
  if (!saved.ok) return { ok: false, reason: saved.reason === "forbidden" ? "forbidden" : "conflict" };

  await insertAiProposal(supabase, {
    worldId: params.worldId,
    campaignId: params.campaignId,
    sessionEventId: params.sessionEventId,
    kind: "update_block",
    targetEntityId: params.entityId,
    payload: { blockId: block.id, npc_item: { name: params.name }, item } as unknown as Json,
    status: "applied",
    autoApplied: true,
    appliedAt: new Date().toISOString(),
  });
  // Le personnage vient de le voir : découvert pour toute la table.
  await revealFacets(supabase, { campaignId: params.campaignId, entityId: params.entityId, facets: [`item:${item.id}`], userId: null, sourceEventId: params.sessionEventId });
  return { ok: true, itemId: item.id, added: true };
}
