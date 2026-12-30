import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import type { IntrigueState } from "@/src/core/intrigues/progress";
import type { IntrigueSideEffect } from "@/src/core/rules/turnUndo";
import type { sceneCalendarDate } from "@/src/core/rules/scene";
import type { RegimeBlockData } from "@/src/core/worldgen/regime";
import type { BlockRow } from "@/src/server/repos/blocks";
import { insertSessionEvent, nextEventSeq } from "@/src/server/repos/sessions";
import { createBlockWithData, updateBlockContent } from "@/src/server/services/blocks";
import { addTimelineEvent } from "@/src/server/services/timeline";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-240 — Les écritures que les intrigues (`intrigues.ts`) et les menaces
 * (`menaces.ts`) partagent : le relevé qui permet « Annuler ce tour », le
 * régime de la ville, l'entrée de la frise. Rien ici ne décide.
 */

/** La semaine de jeu d'un jour de la scène (jour 1 = semaine 0). */
export function weekOfDay(day: number): number {
  return Math.floor(Math.max(0, day - 1) / 7);
}

/** V3.2-112 — Ce qui relève les effets de bord d'une intrigue pendant un tour. */
export interface Releve {
  campaignId: string;
  ecrire: (effet: IntrigueSideEffect) => Promise<void>;
  /** V3.2-145 : l'état d'un bloc `intrigue` avant que le tour le change. */
  intrigue: (blockId: string, data: IntrigueState) => Promise<void>;
  /** V3.2-145 : un relevé vide du tour, dont l'identifiant marque ce que la table `npc_knowledge` apprend pendant ce tour. */
  evenement: () => Promise<string>;
}

/** V3.2-145 — Le relevé d'un tour : chaque écriture du moteur des intrigues pendant ce tour est notée, pour que « Annuler ce tour » la défasse. */
export function releveDuTour(supabase: TypedClient, p: { campaignId: string; sessionId: string; callerId: string }): Releve {
  return {
    campaignId: p.campaignId,
    ecrire: (effet) => releverEffet(supabase, { sessionId: p.sessionId, callerId: p.callerId, effet }),
    intrigue: (blockId, data) => releverIntrigue(supabase, { sessionId: p.sessionId, callerId: p.callerId, blockId, data }),
    evenement: async () =>
      (
        await insertSessionEvent(supabase, {
          sessionId: p.sessionId,
          seq: await nextEventSeq(supabase, p.sessionId),
          kind: "world_update",
          actor: "system",
          actorUserId: p.callerId,
          payload: { __v: 1, note: "" } as unknown as Json,
        })
      ).id,
  };
}

/** Un effet de bord relevé : un `world_update` sans note, invisible dans le fil, payload jamais envoyé au client. */
export async function releverEffet(supabase: TypedClient, p: { sessionId: string; callerId: string; effet: IntrigueSideEffect }): Promise<void> {
  await insertSessionEvent(supabase, {
    sessionId: p.sessionId,
    seq: await nextEventSeq(supabase, p.sessionId),
    kind: "world_update",
    actor: "system",
    actorUserId: p.callerId,
    payload: { __v: 1, note: "", intrigue_effect: p.effet } as unknown as Json,
  });
}

/**
 * V3.2-112 — Le relevé d'une intrigue avant qu'un tour la change : un
 * `world_update` sans note (le fil ne le montre pas, la ligne du tour non
 * plus), dont « Annuler ce tour » remet le bloc (`restaurerIntrigues`). Le
 * fil n'envoie jamais le payload au client : le relevé reste un secret du MJ.
 */
export async function releverIntrigue(supabase: TypedClient, p: { sessionId: string; callerId: string; blockId: string; data: IntrigueState }): Promise<void> {
  await insertSessionEvent(supabase, {
    sessionId: p.sessionId,
    seq: await nextEventSeq(supabase, p.sessionId),
    kind: "world_update",
    actor: "system",
    actorUserId: p.callerId,
    payload: { __v: 1, note: "", intrigue_before: { block_id: p.blockId, data: p.data } } as unknown as Json,
  });
}

/** Le régime de la ville, mis à jour ou né. */
export async function ecrireRegime(supabase: TypedClient, p: { callerId: string; city: { cityId: string; regime: BlockRow | null }; regime: RegimeBlockData; releve?: Releve }): Promise<void> {
  const existing = p.city.regime;
  if (existing) {
    if (p.releve) await p.releve.ecrire({ kind: "block_before", block_id: existing.id, data: existing.data });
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
  else if (p.releve) await p.releve.ecrire({ kind: "block_created", entity_id: p.city.cityId, block_type: "regime" });
}

/** Un dénouement entre dans la frise du monde, réservé au MJ. Sans date de départ au calendrier, la frise ne sait pas le placer. */
export async function ecrireDansLaFrise(
  supabase: TypedClient,
  p: { worldId: string; callerId: string; title: string; summary: string; date: ReturnType<typeof sceneCalendarDate>; releve?: Releve }
): Promise<void> {
  if (!p.date) return;
  const entryId = crypto.randomUUID();
  const res = await addTimelineEvent(supabase, {
    worldId: p.worldId,
    userId: p.callerId,
    target: { kind: "world" },
    entryId,
    sansRevision: true,
    event: { date: p.date, kind: "custom", title: p.title, summary: p.summary, visibility: { level: "gm", scopeId: null }, scope: "detail" },
  });
  if (!res.ok) console.error("Dénouement absent de la frise", p.title, res.reason);
  else if (p.releve) await p.releve.ecrire({ kind: "timeline_entry_added", entry_id: entryId });
}
