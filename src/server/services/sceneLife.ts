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
import type { SceneState } from "@/src/core/rules/scene";
import type { SceneLife } from "@/src/core/rules/sceneLife";
import { lireLaVille } from "@/src/server/services/villeConnue";
import { placeChain } from "@/src/server/services/sceneGeneration";
import { listBlocksByTypesForEntities } from "@/src/server/repos/blocks";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { listWorksAtForPlace } from "@/src/server/repos/relations";
import { listActiveAgenda } from "@/src/server/repos/lifeAgenda";
import type { LigneAgenda } from "@/src/core/worldgen/agenda";
import { repereDeLaVille } from "@/src/core/weather/sceneWeather";
import type { RepereDeLAnnee } from "@/src/core/worldgen/passages";
import { getCalendar } from "@/src/server/services/worlds";
import { avecLesFinancesDuMJ } from "@/src/core/worldgen/financesEnVille";
import { regimeAt, zRegimeBlockData, type RegimeValues } from "@/src/core/worldgen/regime";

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
 * V3.2-34 : le bloc `regime` de la ville (secret du MJ) est lu avec l'infobox,
 * dans la même requête ; il règle la fréquence et la visibilité des événements.
 *
 * V3.2-32 : l'agenda encore valable de la partie (rendez-vous, états) est lu
 * avec, en parallèle : une quatrième lecture, au changement de lieu seulement.
 *
 * V4-215 : une lecture de plus, le calendrier du monde, dans une ville qui a
 * une foire ou un pèlerinage (`history_present.passages`).
 *
 * `null` quand rien ne dit ce qu'est le lieu (ni l'entrée « Type » de son
 * infobox, ni son nom) : la présence reste celle posée à la main.
 */
export async function lireLaVieDuLieu(
  supabase: TypedClient,
  params: { worldId: string; campaignId: string; locationId: string; edges: PartOfEdge[]; gameSeed: number; now: number }
): Promise<{ placeType: OccupantPlaceType; settlement: SettlementBlockData; workers: WikiWorker[]; agenda: LigneAgenda[]; regime: RegimeValues | null; cityId: string | null; annee?: RepereDeLAnnee; quartiers?: SceneLife["quartiers"] } | null> {
  const chain = placeChain(params.locationId, params.edges);
  const [entities, blocks, workerIds, agendaRows] = await Promise.all([
    listEntitiesByIds(supabase, [params.locationId]),
    listBlocksByTypesForEntities(supabase, chain, ["infobox", "settlement", "regime"]),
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
  // V3.2-45 : une personne calculée ancrée garde sa graine dans la relation, pour reprendre sa place.
  const workers = workerIds.map((w) => {
    const seed = zWorksAtMetadata.safeParse(w.metadata);
    return seed.success && seed.data.seed !== undefined ? { entityId: w.entityId, seed: seed.data.seed } : { entityId: w.entityId };
  });
  const agenda = agendaRows.map(({ who, kind, placeId, startsAt, endsAt, reason }) => ({ who, kind, placeId, startsAt, endsAt, reason }));
  // V3.2-34 : le régime de la ville la plus proche qui en a un (bloc MJ, lu sous la RLS de qui mène la partie), à la semaine du jour.
  // Même semaine que `weekOfDay` (intrigues.ts) : le jour 1 ouvre la semaine 0.
  const week = Math.floor(Math.max(0, Math.floor(params.now / 24) - 1) / 7);
  const regimeBlock = chain.map((id) => sorted.find((b) => b.entity_id === id && b.block_type === "regime")).find((b) => b !== undefined);
  const parsedRegime = regimeBlock ? zRegimeBlockData.safeParse(regimeBlock.data) : null;
  const regime = parsedRegime?.success ? regimeAt(parsedRegime.data, week) : null;
  // V4-342 : l'impôt et les armes écrits par le MJ l'emportent sur ce que l'histoire a déduit.
  const settlement = avecLesFinancesDuMJ(settlementForGame(found, params.gameSeed), parsedRegime?.success ? parsedRegime.data : null);
  // V3.2-38 : la page de la ville au bloc `settlement`, d'où se tirent ses notables.
  const cityId = facts.find((f) => f.settlement)?.id ?? null;
  // V4-215 : le calendrier dit quelle semaine est celle de la foire ; lu seulement dans une ville qui a des passages.
  const annee = settlement.history_present?.passages?.some((p) => p.weeks !== null) ? repereDeLaVille(await getCalendar(supabase, params.worldId), settlement) : undefined;
  // V4-351 : le quartier du lieu fixe ses prix ; lu sur le plan, et seulement là où les services suivent la ville (trois lectures de plus).
  const plan = settlement.history_present?.services ? await lireLaVille(supabase, { locationId: params.locationId, edges: params.edges }) : null;
  const bati = plan && chain.map((id) => plan.batiments.get(id)).find((b) => b !== undefined);
  const quartiers = plan ? { ici: bati ? plan.plan.wards[bati.ward]!.kind : null, ville: [...new Set(plan.plan.wards.map((w) => w.kind))] } : undefined;
  return { placeType, settlement, workers, agenda, regime, cityId, ...(annee ? { annee } : {}), ...(quartiers ? { quartiers } : {}) };
}

/** La ville dont on foule les rues, lue sur sa page ; `null` en route ou ailleurs. Coût (docs/QUOTAS.md) : un bloc, et rien quand la scène la porte déjà. */
export async function villeOuLOnEst(supabase: TypedClient, scene: SceneState): Promise<SettlementBlockData | null> {
  if (scene.voyage) return null;
  if (scene.life && scene.life.locationId === scene.locationId) return scene.life.settlement;
  return zSettlementBlockData.safeParse((await listBlocksByTypesForEntities(supabase, [scene.locationId], ["settlement"]))[0]?.data).data ?? null;
}

/**
 * La scène, avec la ville quand on est dans ses rues. Une partie commence là,
 * et la scène n'y porte pas la ville : sa vie calculée demande un type de lieu
 * (taverne, temple…). Pour LIRE ce que la ville offre, jamais pour
 * l'enregistrer : personne n'y est calculé.
 */
export async function dansSaVille(supabase: TypedClient, scene: SceneState): Promise<SceneState> {
  if (scene.life && scene.life.locationId === scene.locationId) return scene;
  const settlement = await villeOuLOnEst(supabase, scene);
  return settlement ? { ...scene, life: { locationId: scene.locationId, cityId: scene.locationId, placeType: "market", settlement, workers: [], agenda: [], regime: null, computed: [], news: [] } } : scene;
}
