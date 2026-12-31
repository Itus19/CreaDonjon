import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { zViesSuivies, type ViesSuivies } from "@/src/core/worldgen/filDeVieEtat";
import { sceneAGarder, zSceneState, type SceneState } from "@/src/core/rules/scene";

type TypedClient = SupabaseClient<Database>;

/**
 * V3-A4 — La scene courante d'une campagne (`scene_states`, une ligne par
 * campagne).
 *
 * La forme est validee par `zSceneState` a la LECTURE comme a l'ecriture.
 * A la lecture parce qu'une colonne `jsonb` ne garantit rien : une scene
 * ecrite par une version anterieure du moteur, ou touchee a la main, doit
 * etre refusee bruyamment plutot que de circuler a moitie formee jusqu'a
 * un declencheur qui s'y casse.
 */

export async function getSceneState(supabase: TypedClient, campaignId: string): Promise<SceneState | null> {
  const { data, error } = await supabase
    .from("scene_states")
    .select("state")
    .eq("campaign_id", campaignId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;

  const parsed = zSceneState.safeParse(data.state);
  if (!parsed.success) {
    throw new Error(
      `Scene illisible pour la campagne ${campaignId} : ${parsed.error.issues
        .map((i) => `${i.path.join(".") || "(racine)"} : ${i.message}`)
        .join(" ; ")}`
    );
  }
  return parsed.data;
}

/** V4-361 — les seules vies suivies de la partie, sans le reste de la scène (la page d'une personne les lit à chaque ouverture, docs/QUOTAS.md). `null` : pas de scène, vies figées ou illisibles. */
export async function getSceneLives(supabase: TypedClient, campaignId: string): Promise<ViesSuivies | null> {
  const { data, error } = await supabase.from("scene_states").select("vies:state->vies").eq("campaign_id", campaignId).maybeSingle();
  if (error) throw new Error(error.message);
  const brut: unknown = data?.vies ?? null;
  if (brut === null) return null;
  const lu = zViesSuivies.safeParse(brut);
  if (lu.success) return lu.data;
  console.error("Vies suivies illisibles", campaignId, lu.error.issues.slice(0, 3));
  return null;
}

/**
 * V4-80 — la scène jouée le plus récemment dans un monde (chaque partie solo a
 * le sien) : la date du jour pour une page de lieu lue hors de la partie. Une
 * ligne au plus, avec les réglages de la partie (sa graine). `null` sans partie, ou sans droit de la lire.
 */
export async function getLatestSceneForWorld(supabase: TypedClient, worldId: string): Promise<{ scene: SceneState; tableSettings: Json | null } | null> {
  const { data, error } = await supabase
    .from("scene_states")
    .select("state, campaigns!inner(world_id, table_settings)")
    .eq("campaigns.world_id", worldId)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const parsed = zSceneState.safeParse(data.state);
  if (parsed.success) return { scene: parsed.data, tableSettings: data.campaigns.table_settings };
  console.error("Scène illisible pour le monde", worldId, parsed.error.issues.slice(0, 3));
  return null;
}

/** Remplace la scene courante. `updatedBy` trace QUI l'a fait avancer — jamais un modele (V3-A4). */
export async function putSceneState(
  supabase: TypedClient,
  params: { campaignId: string; state: SceneState; updatedBy: string | null }
): Promise<void> {
  const state = zSceneState.parse(params.state);
  const { error } = await supabase.from("scene_states").upsert(
    {
      campaign_id: params.campaignId,
      state: sceneAGarder(state) as Json,
      updated_at: new Date().toISOString(),
      updated_by: params.updatedBy,
    },
    { onConflict: "campaign_id" }
  );
  if (error) throw new Error(error.message);
}
