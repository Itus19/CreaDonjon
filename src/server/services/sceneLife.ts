import "server-only";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { PartOfEdge } from "@/src/core/entity-tree/build-tree";
import { zInfoboxBlockData } from "@/src/core/schemas/blocks/infobox";
import { zSettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { placeTypeOf, settlementOf, type PlaceFacts } from "@/src/core/worldgen/placePresence";
import { settlementForGame } from "@/src/core/worldgen/gameSeed";
import type { OccupantPlaceType, WikiWorker } from "@/src/core/worldgen/occupants";
import type { SettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { placeChain } from "@/src/server/services/sceneGeneration";
import { listBlocksByTypesForEntities } from "@/src/server/repos/blocks";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { listWorksAtForPlace } from "@/src/server/repos/relations";
import { listActiveAgenda } from "@/src/server/repos/lifeAgenda";
import type { LigneAgenda } from "@/src/core/worldgen/agenda";

type TypedClient = SupabaseClient<Database>;

const zWorksAtMetadata = z.object({ seed: z.number().int().min(0).max(0xffffffff).optional() });

/**
 * V3.2-31 — Ce qu'il faut lire du wiki pour faire vivre un lieu
 * (`src/core/rules/sceneLife.ts`) : son type, sa ville en agrégat, les PNJ
 * qui y travaillent. Lu une fois, quand la scène change de lieu (trois
 * lectures en parallèle) ; ensuite la présence se recalcule à chaque heure
 * sans aucune requête (`docs/QUOTAS.md`).
 *
 * `gameSeed` (V3.2-90) : la graine du monde de la partie, mêlée à celle de
 * la ville, pour que deux parties sur le même monde n'y croisent pas les
 * mêmes gens.
 *
 * V3.2-32 : l'agenda encore valable de la partie (rendez-vous, états) est lu
 * avec, en parallèle : une quatrième lecture, au changement de lieu seulement.
 *
 * `null` quand rien ne dit ce qu'est le lieu (ni l'entrée « Type » de son
 * infobox, ni son nom) : la présence reste celle posée à la main.
 */
export async function lireLaVieDuLieu(
  supabase: TypedClient,
  params: { worldId: string; campaignId: string; locationId: string; edges: PartOfEdge[]; gameSeed: number; now: number }
): Promise<{ placeType: OccupantPlaceType; settlement: SettlementBlockData; workers: WikiWorker[]; agenda: LigneAgenda[] } | null> {
  const chain = placeChain(params.locationId, params.edges);
  const [entities, blocks, workerIds, agendaRows] = await Promise.all([
    listEntitiesByIds(supabase, [params.locationId]),
    listBlocksByTypesForEntities(supabase, chain, ["infobox", "settlement"]),
    listWorksAtForPlace(supabase, params.worldId, params.locationId),
    // L'agenda n'est jamais essentiel à la scène : une lecture qui échoue (migration pas encore appliquée) est journalisée et la routine seule s'applique.
    listActiveAgenda(supabase, { campaignId: params.campaignId, now: params.now }).catch((erreur: unknown) => {
      console.error("Agenda de la partie illisible, routine seule", erreur);
      return [];
    }),
  ]);
  const sorted = [...blocks].sort((a, b) => a.display_order - b.display_order);
  const facts: PlaceFacts[] = chain.map((id) => {
    const mine = sorted.filter((b) => b.entity_id === id);
    const entries = mine.flatMap((b) => {
      if (b.block_type !== "infobox") return [];
      const parsed = zInfoboxBlockData.safeParse(b.data);
      return parsed.success ? parsed.data.entries : [];
    });
    const settlementBlock = mine.find((b) => b.block_type === "settlement");
    const parsedSettlement = settlementBlock ? zSettlementBlockData.safeParse(settlementBlock.data) : null;
    return { id, entries, settlement: parsedSettlement?.success ? parsedSettlement.data : null };
  });

  const name = entities[0]?.name ?? "";
  const placeType = placeTypeOf(name, facts[0]?.entries ?? []);
  const found = settlementOf(facts);
  if (!placeType || !found) return null;
  const settlement = settlementForGame(found, params.gameSeed);
  // V3.2-45 : une personne calculée ancrée garde sa graine dans la relation, pour reprendre sa place.
  const workers = workerIds.map((w) => {
    const seed = zWorksAtMetadata.safeParse(w.metadata);
    return seed.success && seed.data.seed !== undefined ? { entityId: w.entityId, seed: seed.data.seed } : { entityId: w.entityId };
  });
  const agenda = agendaRows.map(({ who, kind, placeId, startsAt, endsAt, reason }) => ({ who, kind, placeId, startsAt, endsAt, reason }));
  return { placeType, settlement, workers, agenda };
}
