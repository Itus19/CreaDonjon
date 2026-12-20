import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { SceneState } from "@/src/core/rules/scene";
import { vieDansLaScene, type VieDuPnj } from "@/src/core/rules/reposDuPnj";
import { seedFromId } from "@/src/core/rules/priceList";
import { archetypeParCle } from "@/src/core/worldgen/archetypes";
import { archetypeDeVie, metierDesEntrees } from "@/src/core/worldgen/lifeArchetype";
import { zPersonalityBlockData } from "@/src/core/schemas/blocks/personality";
import { zInfoboxBlockData, type InfoboxEntry } from "@/src/core/schemas/blocks/infobox";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { listActiveAgenda } from "@/src/server/repos/lifeAgenda";
import { enHeures } from "@/src/core/worldgen/agenda";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-198 — la vie de chaque PNJ (sa graine, son archétype, son agenda et ses états), pour son repos long
 * (`retourDesUsages`). Son agenda complet (`life_agenda`, ses rendez-vous dans tous les lieux), une
 * requête ; l'archétype d'abord dans la scène (les gens attachés au lieu), sinon sur sa page : choisi à
 * la main (bloc `personality`) ou déduit de son métier (`infobox`), deux petites requêtes pour tous, et
 * sa graine tirée de son identifiant. Sans archétype, `archetype: null` : il dort la nuit. Appelé
 * seulement quand un PNJ vient de dépenser un sort borné.
 */
export async function vieDesPnj(supabase: TypedClient, scene: SceneState, campaignId: string, ids: readonly string[]): Promise<Map<string, VieDuPnj>> {
  const vies = new Map<string, VieDuPnj>();
  const uniques = [...new Set(ids)];
  if (uniques.length === 0) return vies;
  const lignes = await listActiveAgenda(supabase, { campaignId, now: enHeures(scene.time) });
  const aLire: string[] = [];
  for (const id of uniques) {
    const vie = vieDansLaScene(scene, id, lignes);
    if (vie.archetype && vie.seed !== undefined) vies.set(id, { seed: vie.seed, archetype: vie.archetype, agenda: vie.agenda, conditions: vie.conditions });
    else aLire.push(id);
  }
  if (aLire.length === 0) return vies;
  const [personnalites, fiches] = await Promise.all([listBlocksByTypeForEntities(supabase, aLire, "personality"), listBlocksByTypeForEntities(supabase, aLire, "infobox")]);
  const routines = new Map<string, string | null>();
  const infoboxes = new Map<string, InfoboxEntry[]>();
  for (const b of personnalites) {
    const lu = zPersonalityBlockData.safeParse(b.data);
    if (lu.success) routines.set(b.entity_id, lu.data.routine ?? null);
  }
  for (const b of fiches) {
    const lu = zInfoboxBlockData.safeParse(b.data);
    if (lu.success) infoboxes.set(b.entity_id, [...(infoboxes.get(b.entity_id) ?? []), ...lu.data.entries]);
  }
  for (const id of aLire) {
    const cle = archetypeDeVie({ routine: routines.get(id) ?? null, metier: metierDesEntrees(infoboxes.get(id) ?? []) }).key;
    const { agenda, conditions } = vieDansLaScene(scene, id, lignes);
    vies.set(id, { seed: seedFromId(id), archetype: cle ? archetypeParCle(cle) : null, agenda, conditions });
  }
  return vies;
}
