import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { natureARaconter } from "@/src/core/nature/aRaconter";
import { nomsDeLEspece } from "@/src/core/nature/nomDuMonde";
import { dateDeNature, pressionDeLaContree } from "@/src/core/nature/reserve";
import type { SceneState } from "@/src/core/rules/scene";
import type { WeatherContext } from "@/src/core/weather/sceneWeather";
import { blocsDEspece, especesConnues } from "@/src/server/services/pagesDeLaNature";
import { paysDuTour } from "@/src/server/services/recolte";

/**
 * V4-81 — les détails de nature que le récit d'une scène dehors reçoit. Vide
 * dedans, en pleine ville, en mer et en combat.
 *
 * Coût (docs/QUOTAS.md) : dedans, en mer ou en combat, rien. En ville, la
 * version de la carte (gardée en mémoire), les réglages et les lieux parents ;
 * dans la nature, les pages d'espèces du monde en plus (une lecture).
 */
export async function natureDuRecit(
  supabase: SupabaseClient<Database>,
  p: { scene: SceneState; contexte: WeatherContext; motsDuLieu: string; worldId: string; campaignId: string; playerEntityId: string }
): Promise<string[]> {
  const { scene, contexte } = p;
  if (scene.activeCombatId) return [];
  try {
    // Sans la phrase du tour : c'est l'endroit qui compte, pas ce qu'on y dit d'une forêt.
    const pays = await paysDuTour(supabase, { ...p, texte: "" });
    if (pays === "pas_ici") return [];
    const { contree, reglages } = pays;
    const date = dateDeNature(scene.time.day, contexte.calendar, contree.climat.latitude);
    const connues = especesConnues(await blocsDEspece(supabase, p.worldId));
    return natureARaconter({
      contree,
      date,
      pression: pressionDeLaContree(scene.prelevements ?? [], contree.id, date),
      lieu: scene.voyage ? `route-${scene.voyage.index}` : scene.locationId,
      nuitNoire: scene.lighting === "dark",
      savoir: { connues, origine: scene.terroir?.[p.playerEntityId] ?? null },
      nommer: (espece, nomReel) => nomsDeLEspece({ graine: reglages.world_seed || pays.graineDuMonde, espece, nomReel, langue: null, reglage: reglages.solo_nature_names }).nom,
    });
  } catch (e) {
    // Le récit passe d'abord : sans lecture du pays, il se fait sans ces détails.
    console.error("Détails de nature non lus pour le récit", e);
    return [];
  }
}
