import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { SceneState } from "@/src/core/rules/scene";
import { zGeneratedWorldBlockData, type GeneratedWorldBlockData } from "@/src/core/schemas/blocks/generatedWorld";
import { WORLD_TIMELINE_KIND } from "@/src/core/timeline/worldTimeline";
import { ALENTOUR_KM, carteProche, lieuxNommes, ruinesAPortee, sitesToReveal, type LieuDeLaCarte } from "@/src/core/worldgen/reveal";
import { listBlocksByTypeForEntities, type BlockRow } from "@/src/server/repos/blocks";
import { listEntitiesByKinds } from "@/src/server/repos/entities";
import { putSceneState } from "@/src/server/repos/sceneStates";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { REVEAL_MAX_PLACES, creerLesPagesDesVilles } from "@/src/server/services/worldReveal";

type TypedClient = SupabaseClient<Database>;

/** V3.2-194 — au plus tant de ruines par arrivée : une poignée de pages (docs/QUOTAS.md). */
const RUINES_MAX = 10;

/** La carte gardée du monde (bloc `generated_world` de la frise), ou `null` pour un monde sans carte. Deux lectures. */
export async function lireLaCarte(supabase: TypedClient, worldId: string): Promise<{ timelineId: string; block: BlockRow; map: GeneratedWorldBlockData } | null> {
  const [timeline] = await listEntitiesByKinds(supabase, worldId, [WORLD_TIMELINE_KIND]);
  if (!timeline) return null;
  const [block] = await listBlocksByTypeForEntities(supabase, [timeline.id], "generated_world");
  const map = block ? zGeneratedWorldBlockData.safeParse(block.data) : null;
  if (!block || !map?.success) return null;
  return { timelineId: timeline.id, block, map: map.data };
}

/**
 * V3.2-155 — Les lieux alentour naissent pendant la partie. Appelé par
 * `setScene` à chaque changement de lieu, donc à l'ouverture comme à
 * l'arrivée : quand le lieu est dans une ville de la carte (son bloc Ville a
 * un `siteId`, déjà lu avec la vie du lieu) et que ce n'est pas la ville de la
 * dernière fois, le moteur fait naître les lieux à une journée de marche par
 * la route, comme le geste du MJ (« Révéler les lieux alentour »), et garde
 * dans la scène les noms des lieux de la carte un peu plus loin.
 *
 * Les pages restent masquées : le personnage les découvre par le récit, un
 * témoignage ou en y arrivant. Elles sont des faits du monde, pas du tour :
 * « Annuler ce tour » ne les retire pas.
 *
 * Un monde sans carte, ou une ville sans `siteId`, ne lit rien de plus.
 * Coût (docs/QUOTAS.md) : à l'arrivée dans une autre ville de la carte, deux
 * lectures (la frise et sa carte) et le droit de MJ ; la première fois, au
 * plus trente pages de villes, dix ruines et les royaumes qu'elles nomment,
 * avec leurs blocs ; ensuite rien.
 */
export async function faireNaitreAlentour(supabase: TypedClient, p: { worldId: string; userId: string; scene: SceneState }): Promise<SceneState> {
  const life = p.scene.life;
  const siteId = life && life.locationId === p.scene.locationId ? life.settlement.siteId : undefined;
  if (!siteId || p.scene.alentour?.siteId === siteId) return p.scene;
  const carte = await lireLaCarte(supabase, p.worldId);
  if (!carte || !carte.map.world.sites.some((s) => s.id === siteId)) return p.scene;
  if (!(await isWorldAdmin(supabase, { worldId: p.worldId, userId: p.userId }))) return p.scene;

  const placed = new Set(carte.map.places.map((pl) => pl.siteId));
  const siteIds = sitesToReveal(carte.map.world, siteId, { radiusKm: ALENTOUR_KM, placed, max: REVEAL_MAX_PLACES });
  // V3.2-194 : les ruines à une journée de marche naissent aussi, avec le royaume disparu qu'elles nomment.
  const ruinesPlacees = new Set((carte.map.ruinPages ?? []).map((r) => r.siteId));
  const ruinIds = carte.map.history ? ruinesAPortee(carte.map.world, carte.map.history, siteId, { radiusKm: ALENTOUR_KM, placed: ruinesPlacees, max: RUINES_MAX }) : [];
  const nes = await creerLesPagesDesVilles(supabase, { worldId: p.worldId, userId: p.userId, timelineId: carte.timelineId, block: carte.block, map: carte.map, siteIds, ruinIds, figureSiteIds: [siteId] });
  if (!nes.ok) {
    console.error("Lieux alentour : les pages n'ont pas pu naître", p.worldId, siteId, nes.reason);
    return p.scene;
  }
  const pages = new Map(carte.map.places.map((pl) => [pl.siteId, pl.entity.id]));
  siteIds.forEach((id, k) => {
    const cree = nes.created[k];
    if (cree) pages.set(id, cree.id);
  });
  return { ...p.scene, alentour: { siteId, carte: carteProche(carte.map.world, siteId, pages) } };
}

/**
 * V3.2-155 — Les lieux de la carte que la personne qui joue nomme dans son
 * action, avec leur page : un lieu nommé qui n'en a pas encore naît depuis
 * la carte (page masquée, bloc Ville, `siteId`, rattachement à son État)
 * plutôt que d'être inventé par le récit. La scène retient sa page.
 *
 * Aucune lecture tant qu'aucun nom de la carte proche n'est cité (la liste
 * est dans la scène) ; un nom cité qui a déjà sa page ne lit rien non plus.
 * Le déplacement de la narration (`move_to`) peut ensuite y mener.
 */
export async function lieuxDeLaCarteNommes(
  supabase: TypedClient,
  p: { worldId: string; userId: string; campaignId: string; scene: SceneState; playerAction: string }
): Promise<{ id: string; name: string }[]> {
  const alentour = p.scene.alentour;
  if (!alentour) return [];
  const nommes = lieuxNommes(p.playerAction, alentour.carte);
  if (nommes.length === 0) return [];
  const sansPage = nommes.filter((l) => !l.entityId);
  let carteMaj: LieuDeLaCarte[] = alentour.carte;
  if (sansPage.length > 0) {
    const carte = await lireLaCarte(supabase, p.worldId);
    if (carte && (await isWorldAdmin(supabase, { worldId: p.worldId, userId: p.userId }))) {
      const placees = new Map(carte.map.places.map((pl) => [pl.siteId, pl.entity.id]));
      const aCreer = sansPage.filter((l) => !placees.has(l.siteId)).map((l) => l.siteId);
      const nes = await creerLesPagesDesVilles(supabase, { worldId: p.worldId, userId: p.userId, timelineId: carte.timelineId, block: carte.block, map: carte.map, siteIds: aCreer });
      if (nes.ok) aCreer.forEach((id, k) => nes.created[k] && placees.set(id, nes.created[k]!.id));
      else console.error("Lieu nommé : la page n'a pas pu naître depuis la carte", p.worldId, aCreer, nes.reason);
      carteMaj = alentour.carte.map((l) => (l.entityId || !placees.has(l.siteId) ? l : { ...l, entityId: placees.get(l.siteId)! }));
      await putSceneState(supabase, { campaignId: p.campaignId, state: { ...p.scene, alentour: { ...alentour, carte: carteMaj } }, updatedBy: p.userId });
    }
  }
  const pages = new Map(carteMaj.map((l) => [l.siteId, l.entityId]));
  return nommes.flatMap((l) => {
    const id = pages.get(l.siteId);
    return id ? [{ id, name: l.name }] : [];
  });
}
