import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { lightingAt, pieceCourante, type SceneState } from "@/src/core/rules/scene";
import { enPleinSoleil } from "@/src/core/rules/perception";
import { weatherForScene } from "@/src/core/weather/sceneWeather";
import { getCampaignById } from "@/src/server/repos/campaigns";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { loadWeatherContext } from "@/src/server/services/sceneWeather";
import { enPleinSoleilParUneZone } from "@/src/server/services/zonesLecture";
import type { CombatParticipantRow } from "@/src/server/repos/combats";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-106 (E7), V4-190 — la scène solo est-elle en plein soleil ? Dehors (la météo du lieu) et en plein jour.
 * Partagé par le tour des PNJ et leurs tests hors combat ; l'appelant ne le demande que pour une créature
 * qui y est sensible (`litLeSoleil`). Coût (QUOTAS) : rien la nuit ; sinon la partie et le contexte météo.
 * `scene` absente : lue ici (une lecture de plus).
 */
export async function sceneEnPleinSoleil(supabase: TypedClient, p: { campaignId: string; scene?: SceneState | null }): Promise<boolean> {
  const scene = p.scene === undefined ? await getSceneState(supabase, p.campaignId) : p.scene;
  if (!scene || lightingAt(scene.time) !== "bright") return false;
  const partie = await getCampaignById(supabase, p.campaignId);
  if (!partie) return false;
  const meteoCtx = await loadWeatherContext(supabase, { worldId: partie.world_id, campaignId: p.campaignId, locationId: scene.locationId, ciel: scene.ciel, ...(scene.voyage ? { voyage: scene.voyage } : {}) });
  return weatherForScene(meteoCtx, scene.time, pieceCourante(scene)).exposure === "outdoor";
}

/**
 * V4-190 — une ligne du combat à la table est-elle en plein soleil ? La pastille « Plein soleil » du MJ (V4-146)
 * pour tout le combat, sinon l'aura d'un Nimbe sacré (V4-149, sur le plan ou dite à la main). Coût : rien sous la
 * pastille ; sinon une lecture des effets du combat, et seulement si la ligne a un jeton ou une aura dite.
 */
export async function ligneEnPleinSoleil(
  supabase: TypedClient,
  p: { campaignId: string; lighting: string | null | undefined; lignes: readonly CombatParticipantRow[]; pcEntityIds: ReadonlySet<string>; ligne: CombatParticipantRow; callerIsGm: boolean },
): Promise<boolean> {
  if (enPleinSoleil(p.lighting)) return true;
  return enPleinSoleilParUneZone(supabase, { campaignId: p.campaignId, lignes: p.lignes, pcEntityIds: p.pcEntityIds, ligne: p.ligne, callerIsGm: p.callerIsGm });
}
