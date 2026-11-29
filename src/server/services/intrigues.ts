import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { catchUpCity, type CityCatchUp } from "@/src/core/intrigues/catchUp";
import { INTRIGUE_TEMPLATES } from "@/src/core/intrigues/gabarits";
import { placesOfCity, poolFromWiki } from "@/src/core/intrigues/pool";
import type { IntrigueEvent, ResolvedEffect } from "@/src/core/intrigues/progress";
import { DEFAULT_DESTINY, DEFAULT_INTRIGUE_DENSITY } from "@/src/core/intrigues/settings";
import type { IntrigueTemplate } from "@/src/core/intrigues/template";
import { sceneCalendarDate, type SceneState } from "@/src/core/rules/scene";
import { zIntrigueBlockData } from "@/src/core/schemas/blocks/intrigue";
import { zPersonalityBlockData, type PersonalityBlockData } from "@/src/core/schemas/blocks/personality";
import { zSettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { settlementForGame } from "@/src/core/worldgen/gameSeed";
import { applyRegimeEffect, initialRegime, regimeAt, zRegimeBlockData, type RegimeBlockData } from "@/src/core/worldgen/regime";
import type { PartOfEdge } from "@/src/core/entity-tree/build-tree";
import { listBlocksByTypeForEntities, listBlocksByTypesForEntities, listBlocksOfTypeForWorld, type BlockRow } from "@/src/server/repos/blocks";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { listAllRelationsForWorld, listPartOfRelationsForWorld } from "@/src/server/repos/relations";
import { createBlockWithData, updateBlockContent } from "@/src/server/services/blocks";
import { createEntity } from "@/src/server/services/entities";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { addAttitudeEvent } from "@/src/server/services/psyche";
import { addRelation } from "@/src/server/services/relations";
import { placeChain } from "@/src/server/services/sceneGeneration";
import { addTimelineEvent } from "@/src/server/services/timeline";
import { readGameSeed } from "@/src/server/services/tableSettings";
import { getCalendar } from "@/src/server/services/worlds";

type TypedClient = SupabaseClient<Database>;

/**
 * V3.2-109, étape 2 — Les intrigues vivent pendant la partie solo.
 *
 * Appelé quand le temps de la partie franchit une semaine, ou quand le
 * personnage arrive dans une autre ville : le moteur rattrape les semaines
 * de la ville où il se trouve (`catchUpCity`, borné à six mois), puis écrit
 * ce qui en sort par les chemins existants :
 * - une intrigue née devient une fiche réservée au MJ avec son bloc
 *   `intrigue` (ADR 0127) ; une intrigue qui avance met ce bloc à jour ;
 * - un effet sur le régime passe par `applyRegimeEffect` (V3.2-33) ; le bloc
 *   `regime` de la ville naît de `initialRegime` s'il n'existait pas ;
 * - un effet d'attitude passe par le journal de psyché (`applyDelta`) ;
 * - une relation ajoutée naît réservée au MJ ;
 * - un dénouement s'écrit dans la frise du monde, réservé au MJ.
 *
 * L'état d'une personne (morte, disparue…) ne s'écrit pas : il se relit des
 * intrigues (`personStatesOf`, règle 16).
 *
 * Coût (`docs/QUOTAS.md`) : rien aux tours ordinaires. Au passage d'une
 * semaine ou d'une ville, cinq lectures en parallèle puis une par type de
 * bloc ; les écritures suivent ce qui s'est passé (le plus souvent aucune ou
 * une ou deux).
 */

/** La semaine de jeu d'un jour de la scène (jour 1 = semaine 0). */
export function weekOfDay(day: number): number {
  return Math.floor(Math.max(0, day - 1) / 7);
}

const STATUS_LABEL: Record<"succeeded" | "thwarted" | "fizzled", string> = {
  succeeded: "aboutie",
  thwarted: "contrecarrée",
  fizzled: "éteinte d'elle-même",
};

interface CityFound {
  cityId: string;
  cityName: string;
  settlementRaw: unknown;
  regime: BlockRow | null;
}

/** La ville du lieu : le premier lieu de la chaîne `part_of` qui porte un bloc « Ville ». */
async function findCity(supabase: TypedClient, locationId: string, edges: PartOfEdge[]): Promise<CityFound | null> {
  const chain = placeChain(locationId, edges);
  const blocks = await listBlocksByTypesForEntities(supabase, chain, ["settlement", "regime"]);
  const cityId = chain.find((id) => blocks.some((b) => b.entity_id === id && b.block_type === "settlement"));
  if (!cityId) return null;
  const [city] = await listEntitiesByIds(supabase, [cityId]);
  return {
    cityId,
    cityName: city?.name ?? "la ville",
    settlementRaw: blocks.find((b) => b.entity_id === cityId && b.block_type === "settlement")!.data,
    regime: blocks.find((b) => b.entity_id === cityId && b.block_type === "regime") ?? null,
  };
}

/**
 * Rattrape les intrigues de la ville où se trouve la scène, et rend la scène
 * avec sa nouvelle semaine rattrapée. Sans ville connue, ou pour une
 * personne qui n'est pas MJ du monde, la scène revient telle quelle.
 */
export async function faireVivreLesIntrigues(
  supabase: TypedClient,
  params: { campaignId: string; worldId: string; callerId: string; playerEntityId: string | null; scene: SceneState }
): Promise<SceneState> {
  const { scene } = params;
  if (!scene.locationId) return scene;
  const toWeek = weekOfDay(scene.time.day);

  const edges = await listPartOfRelationsForWorld(supabase, params.worldId);
  const city = await findCity(supabase, scene.locationId, edges);
  if (!city) return scene;
  const lastWeek = scene.intrigueWeeks?.[city.cityId] ?? null;
  if (lastWeek !== null && lastWeek >= toWeek) return scene;
  if (!(await isWorldAdmin(supabase, { worldId: params.worldId, userId: params.callerId }))) return scene;

  const settlementParsed = zSettlementBlockData.safeParse(city.settlementRaw);
  if (!settlementParsed.success) return scene;
  const [relations, intrigueBlocks, gameSeed, calendar] = await Promise.all([
    listAllRelationsForWorld(supabase, params.worldId),
    listBlocksOfTypeForWorld(supabase, params.worldId, "intrigue"),
    readGameSeed(supabase, params.campaignId),
    getCalendar(supabase, params.worldId),
  ]);
  const settlement = settlementForGame(settlementParsed.data, gameSeed);

  const places = placesOfCity(city.cityId, edges);
  // `listAllRelationsForWorld` rend tous les types, malgré son type de ligne « famille » : on relit le type comme une chaîne.
  const wikiRelations = relations.map((r) => ({ source: r.source_entity_id, type: String(r.relation_type), target: r.target_entity_id }));
  const candidates = [...new Set(wikiRelations.filter((r) => (r.type === "works_at" || r.type === "located_in") && places.has(r.target)).map((r) => r.source))];
  const personalities = new Map<string, PersonalityBlockData>();
  for (const b of candidates.length > 0 ? await listBlocksByTypeForEntities(supabase, candidates, "personality") : []) {
    const parsed = zPersonalityBlockData.safeParse(b.data);
    if (parsed.success) personalities.set(b.entity_id, parsed.data);
  }

  const regimeParsed = city.regime ? zRegimeBlockData.safeParse(city.regime.data) : null;
  const regime: RegimeBlockData | null = regimeParsed?.success ? regimeParsed.data : null;

  const stored = intrigueBlocks.flatMap((b) => {
    const parsed = zIntrigueBlockData.safeParse(b.data);
    return parsed.success ? [{ block: b, state: parsed.data }] : [];
  });

  const out = catchUpCity({
    pool: poolFromWiki({
      siteId: city.cityId,
      placeIds: places,
      relations: wikiRelations,
      personalities,
      playerId: params.playerEntityId,
      regime: regime ? regimeAt(regime, toWeek) : null,
    }),
    population: settlement.population,
    intrigues: stored.map((s) => s.state),
    // V3.2-113 : les réglages de densité et de destinée viendront de l'écran de début de partie.
    density: DEFAULT_INTRIGUE_DENSITY,
    destiny: DEFAULT_DESTINY,
    gameSeed,
    lastWeek,
    toWeek,
  });

  await appliquer(supabase, { ...params, city, out, stored, regime, settlement, calendar, relations: wikiRelations });
  return { ...scene, intrigueWeeks: { ...(scene.intrigueWeeks ?? {}), [city.cityId]: out.lastWeek } };
}

async function appliquer(
  supabase: TypedClient,
  p: {
    worldId: string;
    callerId: string;
    city: CityFound;
    out: CityCatchUp;
    stored: { block: BlockRow; state: CityCatchUp["changed"][number]["state"] }[];
    regime: RegimeBlockData | null;
    settlement: Parameters<typeof initialRegime>[0];
    calendar: Awaited<ReturnType<typeof getCalendar>>;
    relations: { source: string; type: string; target: string }[];
  }
): Promise<void> {
  const known = new Set(p.relations.map((r) => `${r.source}\u001f${r.type}\u001f${r.target}`));
  let regime = p.regime;
  let regimeTouched = false;
  const dateOf = (week: number) => sceneCalendarDate(week * 7 + 1, p.calendar);

  for (const change of p.out.changed) {
    const template = INTRIGUE_TEMPLATES.find((t) => t.key === change.state.templateKey);
    if (!template) continue;

    // 1. Le bloc de l'intrigue : mis à jour, ou né avec sa fiche.
    if (change.index !== null) {
      const { block } = p.stored[change.index]!;
      const saved = await updateBlockContent(supabase, {
        id: block.id,
        expectedVersion: block.version,
        display: block.display,
        data: change.state,
        visibilityLevel: "gm",
        visibilityScopeId: null,
        changedBy: p.callerId,
      });
      // Une écriture concurrente : l'intrigue avancera au prochain rattrapage, sans appliquer deux fois ses effets.
      if (!saved.ok) {
        console.error("Intrigue non mise à jour, ses effets attendront", block.id, saved.reason);
        continue;
      }
    } else {
      const entity = await createEntity(supabase, { worldId: p.worldId, createdBy: p.callerId, name: `${template.label} (${p.city.cityName})`, entityKind: "event", aliases: [] });
      const created = await createBlockWithData(supabase, {
        entityId: entity.id,
        blockType: "intrigue",
        label: "Intrigue",
        visibilityLevel: "gm",
        visibilityScopeId: null,
        createdBy: p.callerId,
        data: change.state,
      });
      if (!created.ok) {
        console.error("Intrigue née sans son bloc, ses effets ne s'appliquent pas", entity.id);
        continue;
      }
    }

    // 2. Ce qui s'est passé, dans l'ordre.
    for (const event of change.events) {
      for (const effect of event.effects) {
        if (effect.kind === "regime") {
          regime = applyRegimeEffect(regime ?? initialRegime(p.settlement), event.week, effect.aggregate, effect.delta);
          regimeTouched = true;
        } else {
          await appliquerEffet(supabase, { ...p, effect, event, template, known, date: dateOf(event.week) });
        }
      }
      if (event.kind !== "stage_started") await ecrireDenouement(supabase, { worldId: p.worldId, callerId: p.callerId, city: p.city, template, kind: event.kind, date: dateOf(event.week) });
    }
  }

  if (regimeTouched && regime) await ecrireRegime(supabase, { ...p, regime });
}

async function appliquerEffet(
  supabase: TypedClient,
  p: {
    worldId: string;
    callerId: string;
    effect: Exclude<ResolvedEffect, { kind: "regime" }>;
    event: IntrigueEvent;
    template: IntrigueTemplate;
    known: Set<string>;
    date: ReturnType<typeof sceneCalendarDate>;
  }
): Promise<void> {
  const { effect } = p;
  if (effect.kind === "attitude") {
    const deltas = Object.fromEntries((["trust", "affinity", "respect", "fear"] as const).filter((k) => effect[k] !== undefined).map((k) => [k, effect[k]!]));
    const stage = p.template.stages.find((s) => s.key === p.event.stageKey);
    const res = await addAttitudeEvent(supabase, {
      sourceEntityId: effect.from,
      targetEntityId: effect.toward,
      summary: stage ? `${p.template.label} : ${stage.label}` : p.template.label,
      deltas,
      occurredAtIngame: p.date,
      origin: "system",
    });
    if (!res.ok) console.error("Attitude d'intrigue non appliquée", effect.from, effect.toward, res.reason);
  } else if (effect.kind === "relation") {
    const key = `${effect.from}\u001f${effect.type}\u001f${effect.to}`;
    if (p.known.has(key)) return;
    p.known.add(key);
    await addRelation(supabase, {
      worldId: p.worldId,
      sourceEntityId: effect.from,
      targetEntityId: effect.to,
      relationType: effect.type,
      visibilityLevel: "gm",
      visibilityScopeId: null,
      createdBy: p.callerId,
    });
  }
  // `state` : rien à écrire, l'état se relit des intrigues (`personStatesOf`).
}

async function ecrireDenouement(
  supabase: TypedClient,
  p: { worldId: string; callerId: string; city: CityFound; template: IntrigueTemplate; kind: "succeeded" | "thwarted" | "fizzled"; date: ReturnType<typeof sceneCalendarDate> }
): Promise<void> {
  // Sans date de départ au calendrier, la frise ne sait pas placer l'entrée.
  if (!p.date) return;
  const res = await addTimelineEvent(supabase, {
    worldId: p.worldId,
    userId: p.callerId,
    target: { kind: "world" },
    event: {
      date: p.date,
      kind: "custom",
      title: `${p.template.label} (${p.city.cityName}) : ${STATUS_LABEL[p.kind]}`,
      summary: p.template.summary,
      visibility: { level: "gm", scopeId: null },
      scope: "detail",
    },
  });
  if (!res.ok) console.error("Dénouement d'intrigue absent de la frise", p.template.key, res.reason);
}

async function ecrireRegime(supabase: TypedClient, p: { callerId: string; city: CityFound; regime: RegimeBlockData }): Promise<void> {
  const existing = p.city.regime;
  if (existing) {
    const saved = await updateBlockContent(supabase, {
      id: existing.id,
      expectedVersion: existing.version,
      display: existing.display,
      data: p.regime,
      visibilityLevel: "gm",
      visibilityScopeId: null,
      changedBy: p.callerId,
    });
    if (!saved.ok) console.error("Régime de la ville non mis à jour", existing.id, saved.reason);
    return;
  }
  const created = await createBlockWithData(supabase, {
    entityId: p.city.cityId,
    blockType: "regime",
    label: "Régime",
    visibilityLevel: "gm",
    visibilityScopeId: null,
    createdBy: p.callerId,
    data: p.regime,
  });
  if (!created.ok) console.error("Régime de la ville non créé", p.city.cityId);
}
