import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Situation } from "@/src/core/plume/conditions";
import { RANG } from "@/src/core/plume/premiereVue";
import { corpsDuPersonnage, etalDe, fouleDe, serieusementBlesse, soleilBas } from "@/src/core/plume/sensible";
import { zStoredEffectPayload } from "@/src/core/rules/durableEffects";
import { EFFET_LUMIERE } from "@/src/core/rules/lumieres";
import type { SceneState } from "@/src/core/rules/scene";
import { jaugesDeSurvie } from "@/src/core/rules/survival";
import { zRuntimeState } from "@/src/core/schemas/runtimeState";
import type { SceneWeather, WeatherContext } from "@/src/core/weather/sceneWeather";
import { BIOMES } from "@/src/core/worldgen/biomes";
import type { SpacePlan } from "@/src/core/worldgen/spacePlan";
import { listFeatureEffectsForEntity } from "@/src/server/repos/activeEffects";
import { listRuntimeStatesForCampaign } from "@/src/server/repos/runtimeState";
import { planDeLaPiece } from "@/src/server/services/scenePlan";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-307 (`specs/plume-du-moteur.md` §5) — Ce que le personnage peut sentir
 * d'ici, en conditions de la plume. Rien n'est stocké.
 *
 * Appelé en entrant ou quand l'heure a changé, en même temps que la météo dont
 * il reprend la lecture. Coût (docs/QUOTAS.md) : l'état du personnage ; et,
 * quand il ne fait pas plein jour seulement, le plan de la pièce (déjà lu en
 * entrant), puis les effets du personnage si le plan n'a pas de lumière.
 */
export async function ceQuiSeSent(
  supabase: TypedClient,
  p: { campaignId: string; playerEntityId: string },
  t: { scene: SceneState; contexte: WeatherContext; meteo: SceneWeather; presences: number | null; plan: SpacePlan | null }
): Promise<Situation> {
  const { scene, contexte } = t;
  const { weather, exposure, cues } = t.meteo;
  const sombre = scene.lighting !== "bright";
  const [etats, plan] = await Promise.all([
    listRuntimeStatesForCampaign(supabase, { campaignId: p.campaignId, entityIds: [p.playerEntityId] }),
    // Sur la route, le lieu de la scène n'est pas celui où l'on est.
    t.plan ?? (sombre && !scene.voyage ? planDeLaPiece(supabase, scene).then((lu) => lu?.plan ?? null) : null),
  ]);
  const flamme =
    (plan?.furniture.some((f) => f.light !== undefined && !f.broken) ?? false) ||
    (sombre && (await listFeatureEffectsForEntity(supabase, p.playerEntityId, p.campaignId)).some((e) => zStoredEffectPayload.safeParse(e.payload).data?.effectId === EFFET_LUMIERE));

  const etat = zRuntimeState.safeParse(etats[0]?.state).data;
  const survie = scene.survival?.[p.playerEntityId];
  const jauges = survie ? jaugesDeSurvie(survie, scene.time.hour) : null;
  const dangers = scene.milieu?.[p.playerEntityId]?.actifs ?? [];
  const ici = scene.life?.locationId === scene.locationId && !scene.voyage ? scene.life : null;
  return {
    exposition: exposure,
    temperature: weather.feel,
    saison: weather.season,
    ciel: weather.sky,
    precipitation: weather.precipitation,
    vent: weather.wind,
    brouillard: weather.fog,
    percu: cues[0] ?? null,
    biome: BIOMES.find((b) => b === contexte.biome) ?? null,
    lieu: ici?.placeType ?? null,
    rang: ici ? RANG[ici.settlement.wealth] : null,
    foule: t.presences === null ? null : fouleDe(t.presences, plan ? plan.width * plan.depth : null),
    flamme,
    soleil_bas: soleilBas(scene.time.hour),
    ...etalDe(scene.voyage ? [] : (contexte.offres ?? [])),
    ...(etat
      ? corpsDuPersonnage({
          epuisement: etat.exhaustion,
          conditions: etat.conditions,
          blesse: serieusementBlesse(etat.hp.current, etat.xp),
          faim: jauges?.faim === "pressante",
          soif: jauges?.soif === "pressante",
          froid: dangers.includes("froid_extreme") || dangers.includes("eau_glacee"),
          chaleur: dangers.includes("chaleur_extreme"),
        })
      : {}),
  };
}
