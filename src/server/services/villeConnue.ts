import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { placeChain } from "@/src/core/entity-tree/placeChain";
import { zInfoboxBlockData } from "@/src/core/schemas/blocks/infobox";
import { zSettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { placeTypeOf } from "@/src/core/worldgen/placePresence";
import { batimentsDesLieux } from "@/src/core/worldgen/ville/lieuxDuPlan";
import { planDeVille } from "@/src/core/worldgen/ville/planDeVille";
import { vueDeVilleConnue, type LieuDeVille, type VueDeVille } from "@/src/core/worldgen/ville/vueDeVille";
import { listBlocksByTypeForEntities, listBlocksByTypesForEntities } from "@/src/server/repos/blocks";
import { getCampaignById } from "@/src/server/repos/campaigns";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { listPartOfRelationsForWorld } from "@/src/server/repos/relations";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { listDiscoveredEntityIds } from "@/src/server/services/discoveries";

type TypedClient = SupabaseClient<Database>;

export type VilleConnueResult =
  | { ok: true; town: { id: string; name: string }; view: VueDeVille }
  | { ok: false; reason: "not_found" | "no_scene" | "no_town" };

/**
 * V3.2-132 — le plan de la ville où se trouve le personnage, tel que la
 * personne qui joue le connaît. La ville est le premier lieu de la chaîne
 * `part_of` de la scène qui porte un bloc « Ville » ; ses lieux sont ses
 * enfants directs, rangés par date de création (l'ordre où ils prennent leur
 * bâtiment, V3.2-131). Le plan se tire ici (rien n'est stocké) et se filtre
 * par `vueDeVilleConnue` avant l'envoi (règle absolue 5).
 *
 * Coût (docs/QUOTAS.md) : six lectures en quatre vagues (campagne et scène ;
 * relations `part_of` et découvertes ; blocs de la chaîne ; lieux et leurs
 * infobox), à l'ouverture de l'onglet Carte seulement, jamais sondé.
 */
export async function loadVilleConnue(supabase: TypedClient, params: { campaignId: string; userId: string }): Promise<VilleConnueResult> {
  const [campaign, scene] = await Promise.all([getCampaignById(supabase, params.campaignId), getSceneState(supabase, params.campaignId)]);
  if (!campaign) return { ok: false, reason: "not_found" };
  if (!scene) return { ok: false, reason: "no_scene" };

  const [edges, decouverts] = await Promise.all([
    listPartOfRelationsForWorld(supabase, campaign.world_id),
    listDiscoveredEntityIds(supabase, params.campaignId, params.userId),
  ]);
  const chain = placeChain(scene.locationId, edges);
  const blocks = await listBlocksByTypesForEntities(supabase, chain, ["settlement"]);
  const townId = chain.find((id) => blocks.some((b) => b.entity_id === id));
  if (!townId) return { ok: false, reason: "no_town" };
  const settlement = zSettlementBlockData.safeParse(blocks.find((b) => b.entity_id === townId)!.data);
  if (!settlement.success) return { ok: false, reason: "no_town" };

  const enfants = edges.filter((e) => e.target_entity_id === townId).map((e) => e.source_entity_id);
  const [entities, infoboxes] = await Promise.all([
    listEntitiesByIds(supabase, [townId, ...enfants]),
    listBlocksByTypeForEntities(supabase, enfants, "infobox"),
  ]);
  const town = entities.find((e) => e.id === townId);
  const lieux: LieuDeVille[] = entities
    .filter((e) => e.id !== townId)
    .sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id))
    .map((e) => {
      const entries = infoboxes
        .filter((b) => b.entity_id === e.id)
        .flatMap((b) => {
          const parsed = zInfoboxBlockData.safeParse(b.data);
          return parsed.success ? parsed.data.entries : [];
        });
      return { id: e.id, name: e.name, type: placeTypeOf(e.name, entries) };
    });

  const plan = planDeVille(settlement.data);
  const batiments = batimentsDesLieux(plan, lieux, settlement.data.seed);
  // Le lieu de la scène, s'il est l'un des lieux de la ville (pas la ville elle-même : on est alors dans la rue).
  const ici = chain.find((id) => lieux.some((l) => l.id === id)) ?? null;
  return {
    ok: true,
    town: { id: townId, name: town?.name ?? "" },
    view: vueDeVilleConnue({ plan, lieux, batiments, decouverts, ici }),
  };
}
