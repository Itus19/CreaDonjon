import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { eventTypeOf } from "@/src/core/worldgen/events";
import { dire } from "@/src/server/services/recueilDesFaits";
import { delaisPerimes, heuresDesNouvelles, marquerLAnnonce, nouvelleAnnoncee, nouvellesEnAvance, nouvelleUtile, phraseDeLAnnonce } from "@/src/core/worldgen/nouvelles";
import { seasonOfDate } from "@/src/core/calendar/startDate";
import { anneeDesNouvelles, sceneCalendarDate, type SceneState } from "@/src/core/rules/scene";
import { capitaleDuMaitre } from "@/src/core/worldgen/history/present";
import { esquissesIci, presentsIci } from "@/src/core/rules/scenePresence";
import { zSettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { listBlocksOfTypeForWorld } from "@/src/server/repos/blocks";
import { weekOfDay } from "@/src/server/services/effetsDIntrigue";
import { ecrireHautsFaits } from "@/src/server/services/hautsFaits";
import { lireLaCarte } from "@/src/server/services/lieuxAlentour";
import { addAttitudeEvent } from "@/src/server/services/psyche";
import { getCalendar } from "@/src/server/services/worlds";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-46 (specs/vie-du-monde.md §8.1) — Les délais des nouvelles vers la ville
 * où l'on est, par les routes de la carte, gardés dans la scène : les rumeurs
 * des autres villes, la réputation et le récit les lisent sans rien relire.
 *
 * V4-325 : avec eux, le délai depuis la capitale de l'État et l'année du
 * calendrier, lus dans les mêmes lectures.
 *
 * Coût (docs/QUOTAS.md) : rien tant qu'ils valent (même ville, moins d'un
 * mois) ni pour une ville hors d'une carte ; sinon trois lectures (la carte,
 * les villes du monde, le calendrier), à l'arrivée dans une ville.
 */
export async function connaitreLesDelais(supabase: TypedClient, p: { worldId: string; scene: SceneState }): Promise<SceneState> {
  const life = p.scene.life;
  const cityId = life && life.locationId === p.scene.locationId ? life.cityId : undefined;
  const siteId = life?.settlement.siteId;
  const week = weekOfDay(p.scene.time.day);
  if (!cityId || !siteId || !delaisPerimes(p.scene.delaisDeNouvelles, cityId, week)) return p.scene;
  const [carte, villes, calendrier] = await Promise.all([lireLaCarte(supabase, p.worldId), listBlocksOfTypeForWorld(supabase, p.worldId, "settlement"), getCalendar(supabase, p.worldId)]);
  if (!carte) return p.scene;
  const date = sceneCalendarDate(p.scene.time.day, calendrier);
  const parSite = heuresDesNouvelles(carte.map.world, siteId, { hiver: date !== null && seasonOfDate(date, calendrier) === "winter", resume: carte.map.history ?? null });
  const heures: Record<string, number | null> = {};
  for (const b of villes) {
    const lu = zSettlementBlockData.safeParse(b.data);
    if (lu.success && lu.data.siteId) heures[b.entity_id] = parSite.get(lu.data.siteId) ?? null;
  }
  // V4-325 : d'où partent les nouvelles du trône, et où tombe l'année, pour savoir quand un trouble de l'année arrive ici.
  const capitale = capitaleDuMaitre(carte.map.history ?? null, siteId);
  const annee = anneeDesNouvelles(p.scene.time.day, calendrier);
  return { ...p.scene, delaisDeNouvelles: { cityId, week, heures, ...(capitale ? { trone: parSite.get(capitale.capitalSiteId) ?? null } : {}), ...(annee ? { annee } : {}) } };
}

/** Ce que retient un présent à qui le personnage apprend quelque chose : un service pour une alerte, de l'intérêt pour le reste. */
const SOUVENIR_UTILE = { trust_distrust: 6, friendship_hostility: 4, respect_contempt: 3 } as const;
const SOUVENIR_CURIEUX = { friendship_hostility: 2, interest_indifference: 4 } as const;

/**
 * V4-46 — Le personnage annonce ici une nouvelle que la route n'a pas encore
 * apportée. Le moteur le reconnaît dans sa phrase, parmi ce que le personnage
 * sait vraiment : la ville la sait désormais, les présents lui en savent gré,
 * et le service rendu devient un haut fait que la ville raconte.
 *
 * Tout est lié au tour : « Annuler ce tour » le défait. Coût : rien sans
 * nouvelle annoncée ; sinon le haut fait (`ecrireHautsFaits`) et un souvenir
 * par présent du wiki.
 */
export async function annoncerLaNouvelle(
  supabase: TypedClient,
  p: { scene: SceneState; texte: string; worldId: string; campaignId: string; callerId: string; pcEntityId: string; pcName: string; sessionEventId: string | null }
): Promise<{ scene: SceneState; fait: string } | null> {
  const { scene } = p;
  const cityId = scene.life && scene.life.locationId === scene.locationId ? (scene.life.cityId ?? null) : null;
  if (!cityId || scene.activeCombatId || !p.sessionEventId) return null;
  const heure = scene.time.day * 24 + scene.time.hour;
  const dite = nouvelleAnnoncee(p.texte, nouvellesEnAvance({ sues: scene.nouvellesSues, delais: scene.delaisDeNouvelles, cityId, heure }));
  if (!dite) return null;
  const presents = presentsIci(scene).map((x) => x.entityId).filter((id) => id !== p.pcEntityId);
  const figurants = esquissesIci(scene).length;
  if (presents.length + figurants === 0) return null;

  const { nouvelle } = dite;
  const quoi = (eventTypeOf(nouvelle.key)?.label ?? "un événement").toLowerCase();
  const utile = nouvelleUtile(nouvelle.key);
  await ecrireHautsFaits(
    supabase,
    { worldId: p.worldId, campaignId: p.campaignId, sessionEventId: p.sessionEventId, callerId: p.callerId, pcEntityId: p.pcEntityId, pcName: p.pcName, placeId: scene.locationId, hour: heure, presentIds: presents, anonymousWitnesses: figurants },
    [{ kind: "service_rendu", gravity: utile ? "notable" : "mineur", victimId: null, victimeTemoin: true, phrase: `a apporté avant tout le monde la nouvelle de ${nouvelle.ville} (${quoi})` }]
  );
  for (const npcId of presents) {
    const r = await addAttitudeEvent(supabase, {
      sourceEntityId: npcId,
      targetEntityId: p.pcEntityId,
      summary: `Lui a appris ce qui s'est passé à ${nouvelle.ville} (${quoi}).`.slice(0, 300),
      deltas: utile ? SOUVENIR_UTILE : SOUVENIR_CURIEUX,
      occurredAtIngame: null,
      origin: "system",
      sessionEventId: p.sessionEventId,
    });
    if (!r.ok) console.error("Souvenir d'une nouvelle annoncée non écrit", npcId, r.reason);
  }
  return { scene: { ...scene, nouvellesSues: marquerLAnnonce(scene.nouvellesSues ?? [], nouvelle.id, cityId) }, fait: dire({ sorte: "nouvelle_annoncee", moyen: { cle: nouvelle.key, nom: nouvelle.ville }, texte: phraseDeLAnnonce(nouvelle) }) };
}
