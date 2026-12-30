import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { suiteDuCombat } from "@/src/core/voyage/bandes";
import { cumuler, faitsEnAttente } from "@/src/core/worldgen/history/sim/faits";
import { saisonDeLaSimulation, type SceneState } from "@/src/core/rules/scene";
import type { Database } from "@/src/types/database";
import { getCampaignById } from "@/src/server/repos/campaigns";
import { getSceneState, putSceneState } from "@/src/server/repos/sceneStates";
import { getCalendar } from "@/src/server/services/worlds";

/**
 * V4-216 (specs/histoire-du-monde.md §13.4 et §13.8) — Un combat contre les
 * gens d'une bande est fini : ses morts, et son chef s'il est tombé, attendent
 * dans la scène le pas annuel de l'histoire (`faitsQuiPesent`). La scène oublie
 * la rencontre.
 *
 * Coût : rien sans bande dans la scène, ni sans mort ; sinon la scène, la
 * partie, le calendrier, puis la scène écrite.
 */
export async function apresLeCombatDeLaBande(
  supabase: SupabaseClient<Database>,
  p: { campaignId: string; callerId: string; scene: SceneState; gagne: boolean; morts: ReadonlySet<string> }
): Promise<string[]> {
  const rencontre = p.scene.bandeCroisee;
  // Un autre combat, pendant que les gens d'une bande passée courent encore : il ne la concerne pas.
  if (!rencontre || !rencontre.creatures.some((id) => p.morts.has(id))) return [];
  const [scene, campaign] = await Promise.all([getSceneState(supabase, p.campaignId), getCampaignById(supabase, p.campaignId)]);
  if (!scene?.bandeCroisee) return [];
  const { bandeCroisee: _finie, ...reste } = scene;
  void _finie;
  const quand = campaign?.world_id ? saisonDeLaSimulation(scene.time.day, await getCalendar(supabase, campaign.world_id)) : null;
  const suite = quand ? suiteDuCombat({ rencontre, morts: p.morts, gagne: p.gagne, quand }) : null;
  // Une année de marge, comme les autres faits du tour (`faitsQuiPesent.ts`).
  const faitsQuiPesent = suite && quand ? cumuler(faitsEnAttente(scene.faitsQuiPesent ?? [], quand.annee - 2), suite.fait) : scene.faitsQuiPesent;
  await putSceneState(supabase, { campaignId: p.campaignId, state: { ...reste, ...(faitsQuiPesent ? { faitsQuiPesent } : {}) }, updatedBy: p.callerId });
  return suite?.phrases ?? [];
}
