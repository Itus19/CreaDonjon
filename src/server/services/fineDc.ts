import "server-only";
import { tempeteDeSable } from "@/src/core/rules/milieu";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { CheckTier } from "@/src/core/rules/checkDifficulty";
import { dcForTier } from "@/src/core/rules/checkDifficulty";
import { sousFormeGazeuse } from "@/src/core/rules/formeGazeuse";
import { MIN_DC, drawThingQuality, fineDc, hasteInText, readThing, taskOf, thingDc, thingLabelFr, type CheckTask, type FineDcResult, type FineDcScene } from "@/src/core/rules/fineDc";
import { pieceCourante } from "@/src/core/rules/scene";
import { niveauIci } from "@/src/core/rules/donjonsEtat";
import { ddDeLaRecherche } from "@/src/core/rules/mecanismes";
import { ddDeLaPorte, estLaPorte } from "@/src/core/worldgen/history/donjons/enigmes";
import { cleDObjet, minutesAbsolues, ouvertureSansMagie } from "@/src/core/rules/objetDuMonde";
import { deriveSeed } from "@/src/core/worldgen/seed";
import { weatherForScene } from "@/src/core/weather/sceneWeather";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { loadWeatherContext } from "@/src/server/services/sceneWeather";
import { ddDesChosesCachees } from "@/src/server/services/checkClues";

type TypedClient = SupabaseClient<Database>;

/** Les tâches que la météo touche : on ne la lit que pour elles (ADR 0147 §4). */
const WEATHER_TASKS = new Set<CheckTask>(["lock", "climb", "search", "look"]);

/**
 * V3.2-277 (ADR 0147) — Le DD fin d'un test de compétence ou de
 * caractéristique, calculé par le moteur à la pose de la demande.
 *
 * La base : la chose cachée la plus facile pour une fouille, sinon la chose
 * que la phrase vise (serrure, mur, porte, qualité tirée à graine fixe),
 * sinon le palier (du modèle, ou « moyen » pour une phrase claire). Sans
 * aucune des trois, rien : le test reste sans DD, comme avant.
 *
 * Coût : la scène (une lecture) ; pour une fouille, les blocs de la cible ;
 * pour une tâche que la météo touche, son contexte (`loadWeatherContext`).
 * Aucun appel d'IA (règle 8).
 */
export async function ddFinDuTest(
  supabase: TypedClient,
  params: {
    ctx: CharacterActionContext;
    worldId: string;
    campaignId: string;
    check: { kind: "skill_check" | "ability_check"; actionId: string };
    targetId: string | null;
    text: string;
    tier: CheckTier | undefined;
  }
): Promise<(FineDcResult & { impossible?: undefined }) | { impossible: "magic_lock"; label: string } | null> {
  const scene = await getSceneState(supabase, params.campaignId);
  const thing = readThing(params.text, params.check);
  const task = taskOf(params.check, thing?.kind ?? null);

  let base: { label: string; dc: number } | null = null;
  // V4-359 : dans un niveau de donjon, la porte a sa solidité, et chercher a la même difficulté qu'il y ait quelque chose ou non.
  const niveau = scene ? niveauIci(scene) : null;
  if (task === "search" || task === "look") {
    const cache = await ddDesChosesCachees(supabase, { campaignId: params.campaignId, actorEntityId: params.ctx.entityId, targetId: params.targetId, text: params.text });
    // ADR 0147 §6 : la base s'appelle « fouille », qu'une chose soit cachée ou non.
    if (cache !== null) base = { label: "fouille", dc: cache };
    else if (niveau && !niveau.written && !params.targetId) base = { label: "fouille", dc: ddDeLaRecherche(niveau.rang) };
    else if (params.tier) base = { label: "fouille", dc: dcForTier(params.tier) };
  }
  // V4-116 (G1) : la chose qu'un sort a touchée — déverrouillée (Déblocage), rien ne résiste ; sous Verrou magique,
  // aucune ouverture sans magie (SRD 5.2.1) : pas de jet du tout, le tour est refusé avant tout dé.
  // V4-195 (Forme gazeuse) : le nuage de brume passe par les interstices d'une porte fermée, même à clé ou sous Verrou
  // magique : la porte ne s'ouvre pas, il la traverse, sans jet qui compte.
  if (!base && thing && (thing.kind === "lock" || thing.kind === "forcible") && sousFormeGazeuse(params.ctx.activeEffects.flatMap((e) => e.conditions))) {
    base = { label: `${thing.noun} : par les interstices (Forme gazeuse)`, dc: MIN_DC };
  }
  if (!base && thing && scene && (thing.kind === "lock" || thing.kind === "forcible")) {
    const cle = { locationId: scene.locationId, piece: pieceCourante(scene), nom: thing.noun };
    const ouverture = ouvertureSansMagie(scene.objetsDuMonde?.[cleDObjet(cle)], params.ctx.entityId, minutesAbsolues(scene.time));
    if (ouverture === "verrou_magique") return { impossible: "magic_lock", label: `${thing.noun} sous verrou magique` };
    if (ouverture === "libre") base = { label: `${thing.noun} déverrouillée`, dc: MIN_DC };
  }
  if (!base && niveau?.puzzle && params.check.actionId === "history") base = { label: "énigme", dc: ddDeLaRecherche(niveau.rang) };
  if (!base && niveau?.door && thing && thing.kind !== "wall" && estLaPorte(thing)) base = ddDeLaPorte(niveau.rang, thing.kind);
  if (!base && thing && scene) {
    const life = scene.life && scene.life.locationId === scene.locationId ? scene.life : null;
    const seed = deriveSeed(life?.settlement.seed ?? 0, scene.locationId, pieceCourante(scene) ?? "", thing.kind, thing.noun);
    const quality = drawThingQuality(thing.kind, life?.settlement.wealth ?? "correcte", seed);
    base = { label: thingLabelFr(thing.kind, quality), dc: thingDc(thing.kind, quality) };
  }
  if (!base && params.tier) base = { label: "difficulté courante", dc: dcForTier(params.tier) };
  if (!base) return null;

  let outdoors: FineDcScene["outdoors"] = null;
  if (scene && WEATHER_TASKS.has(task)) {
    const weatherCtx = await loadWeatherContext(supabase, { worldId: params.worldId, campaignId: params.campaignId, locationId: scene.locationId, ciel: scene.ciel, ...(scene.voyage ? { voyage: scene.voyage } : {}) });
    const meteo = weatherForScene(weatherCtx, scene.time, pieceCourante(scene));
    if (meteo.exposure === "outdoor") outdoors = { precipitation: meteo.weather.precipitation, wind: meteo.weather.wind, ...(tempeteDeSable(meteo.weather.wind, weatherCtx.biome) ? { sable: true } : {}) };
  }

  const tools = (params.ctx.inventoryData?.items ?? []).flatMap((item) => {
    const ref = (item as { ref?: { kind: string; key?: string } }).ref;
    return ref?.kind === "rule" && ref.key ? [ref.key] : [];
  });

  return fineDc({
    base,
    task,
    scene: {
      lighting: scene?.lighting ?? "bright",
      darkvision: (params.ctx.sheet.senses.darkvision?.value ?? 0) > 0,
      outdoors,
      haste: (scene?.activeCombatId ?? null) !== null || hasteInText(params.text),
      tools,
      // ADR 0147 §4 : l'aide d'un compagnon n'est posée aujourd'hui que pour une attaque en combat.
      help: false,
    },
  });
}
