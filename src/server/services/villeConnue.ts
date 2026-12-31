import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { placeChain } from "@/src/core/entity-tree/placeChain";
import type { PartOfEdge } from "@/src/core/entity-tree/build-tree";
import { zInfoboxBlockData } from "@/src/core/schemas/blocks/infobox";
import { zSettlementBlockData, type SettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { foiEcrite } from "@/src/core/worldgen/lieuxDeCulte";
import { placeTypeOf } from "@/src/core/worldgen/placePresence";
import { batimentsDesLieux, type BatimentDuPlan } from "@/src/core/worldgen/ville/lieuxDuPlan";
import { planDeVille, type TownPlan } from "@/src/core/worldgen/ville/planDeVille";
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

/** V3.2-163 — la ville d'un lieu, tirée de sa graine : ce que la carte et la marche dans les rues partagent. */
export interface VilleDuLieu {
  townId: string;
  townName: string;
  /** La chaîne `part_of` du lieu, de lui-même jusqu'à la racine. */
  chain: string[];
  settlement: SettlementBlockData;
  plan: TownPlan;
  lieux: LieuDeVille[];
  batiments: Map<string, BatimentDuPlan>;
}

/**
 * La ville est le premier lieu de la chaîne `part_of` qui porte un bloc
 * « Ville » ; ses lieux sont ses enfants directs, rangés par date de création
 * (l'ordre où ils prennent leur bâtiment, V3.2-131). Le plan se tire ici, rien
 * n'est stocké. Coût : une lecture des blocs de la chaîne ; puis, s'il y a une
 * ville, une des lieux et une de leurs infobox, en parallèle.
 */
export async function lireLaVille(supabase: TypedClient, params: { locationId: string; edges: PartOfEdge[] }): Promise<VilleDuLieu | null> {
  const { edges } = params;
  const chain = placeChain(params.locationId, edges);
  const blocks = await listBlocksByTypesForEntities(supabase, chain, ["settlement"]);
  const townId = chain.find((id) => blocks.some((b) => b.entity_id === id));
  if (!townId) return null;
  const settlement = zSettlementBlockData.safeParse(blocks.find((b) => b.entity_id === townId)!.data);
  if (!settlement.success) return null;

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
      const foi = foiEcrite(entries);
      return { id: e.id, name: e.name, type: placeTypeOf(e.name, entries), ...(foi ? { foi } : {}) };
    });
  const plan = planDeVille(settlement.data);
  return { townId, townName: town?.name ?? "", chain, settlement: settlement.data, plan, lieux, batiments: batimentsDesLieux(plan, lieux, settlement.data.seed) };
}

/**
 * V3.2-132 — le plan de la ville où se trouve le personnage, tel que la
 * personne qui joue le connaît, filtré par `vueDeVilleConnue` avant l'envoi
 * (règle absolue 5). V3.2-163 : avec le tronçon où il se tient et ceux qu'il a
 * parcourus.
 *
 * V5-12 : `lieu` ouvre la page d'une autre ville ou d'un village déjà découvert.
 *
 * Coût (docs/QUOTAS.md) : six lectures en quatre vagues (campagne et scène ;
 * relations `part_of` et découvertes ; blocs de la chaîne ; lieux et leurs
 * infobox), à l'ouverture du palier seulement, jamais sondé.
 */
export async function loadVilleConnue(supabase: TypedClient, params: { campaignId: string; userId: string; lieu?: string | undefined }): Promise<VilleConnueResult> {
  const [campaign, scene] = await Promise.all([getCampaignById(supabase, params.campaignId), getSceneState(supabase, params.campaignId)]);
  if (!campaign) return { ok: false, reason: "not_found" };
  if (!scene) return { ok: false, reason: "no_scene" };

  const [edges, decouverts] = await Promise.all([
    listPartOfRelationsForWorld(supabase, campaign.world_id),
    listDiscoveredEntityIds(supabase, params.campaignId, params.userId),
  ]);
  // V5-12 : une autre ville que celle où l'on est, ouverte depuis la contrée ; il faut l'avoir découverte.
  if (params.lieu !== undefined && !decouverts.has(params.lieu) && !placeChain(scene.locationId, edges).includes(params.lieu)) return { ok: false, reason: "no_town" };
  const ville = await lireLaVille(supabase, { locationId: params.lieu ?? scene.locationId, edges });
  if (!ville) return { ok: false, reason: "no_town" };
  const { townId, lieux, plan, batiments } = ville;
  const chain = placeChain(scene.locationId, edges);
  // Le lieu de la scène, s'il est l'un des lieux de la ville (pas la ville elle-même : on est alors dans la rue).
  const ici = chain.find((id) => lieux.some((l) => l.id === id)) ?? null;
  const rue = scene.street && scene.street.townId === townId ? scene.street : null;
  return {
    ok: true,
    town: { id: townId, name: ville.townName },
    view: vueDeVilleConnue({
      plan,
      lieux,
      batiments,
      decouverts,
      ici,
      parcourus: scene.streetsWalked?.[townId] ?? [],
      rueIci: ici === null ? (rue?.piece ?? null) : null,
    }),
  };
}
