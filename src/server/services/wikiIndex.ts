import "server-only";
import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { wikiChunks, type WikiChunk } from "@/src/core/rag/chunks";
import { isSystemKind } from "@/src/core/entities/systemKinds";
import type { VisibilityLevel } from "@/src/core/visibility";
import {
  deleteChunksByIds,
  insertChunks,
  latestChunkAt,
  listChunkKeysForSources,
  listEntitiesChangedSince,
  listEntitiesForIndex,
  listEntityIdsWithTextChangedSince,
  listTextBlocksForEntities,
  type NewChunk,
} from "@/src/server/repos/chunks";

type TypedClient = SupabaseClient<Database>;

/** Le cahier privé n'est pas du wiki ; les genres système non plus (SCHEMA.md §5). */
function indexable(kind: string): boolean {
  return kind !== "notes" && !isSystemKind(kind);
}

/** L'empreinte d'un chunk : son texte ET sa visibilité, pour qu'un changement de l'une ou de l'autre réécrive le chunk. */
export function chunkHash(c: Pick<WikiChunk, "content" | "visibility">): string {
  return createHash("sha256").update(`${c.visibility.level}|${c.visibility.scopeId ?? ""}|${c.content}`).digest("hex");
}

/**
 * V3.2-261 (ADR 0143) — met l'index du monde au niveau du wiki, sans appel
 * d'IA (les vecteurs viennent après, par la file).
 *
 * Repère : la date du dernier chunk écrit. Seules les fiches modifiées depuis
 * (ou dont un bloc texte l'a été) sont relues ; pour chacune, on compare les
 * chunks voulus (`wikiChunks`) à ceux qui existent par leur empreinte : on
 * insère ce qui manque, on retire ce qui n'est plus voulu. Un bloc supprimé
 * laisse des chunks orphelins que la recherche écarte (bloc introuvable) et
 * retire.
 *
 * Coût (docs/QUOTAS.md) : deux lectures légères quand rien n'a changé ; la
 * première fois, tout le monde est lu, par pages de mille lignes.
 */
export async function syncWorldChunks(supabase: TypedClient, worldId: string): Promise<{ inserted: number; deleted: number }> {
  const since = await latestChunkAt(supabase, worldId);
  const [changed, textChangedIds] = await Promise.all([
    listEntitiesChangedSince(supabase, worldId, since),
    since ? listEntityIdsWithTextChangedSince(supabase, worldId, since) : Promise.resolve([] as string[]),
  ]);
  const known = new Set(changed.map((e) => e.id));
  const extra = textChangedIds.filter((id) => !known.has(id));
  const entities = [...changed, ...(extra.length > 0 ? await listEntitiesForIndex(supabase, extra) : [])];
  if (entities.length === 0) return { inserted: 0, deleted: 0 };

  const alive = entities.filter((e) => e.deleted_at === null && indexable(e.entity_kind));
  const blocks = await listTextBlocksForEntities(supabase, alive.map((e) => e.id));
  const blocksByEntity = new Map<string, typeof blocks>();
  for (const b of blocks) blocksByEntity.set(b.entity_id, [...(blocksByEntity.get(b.entity_id) ?? []), b]);

  const wanted = new Map<string, NewChunk>();
  for (const e of alive) {
    const chunks = wikiChunks(
      { id: e.id, name: e.name },
      (blocksByEntity.get(e.id) ?? []).map((b) => ({
        id: b.id,
        blockType: "text",
        data: b.data,
        visibility: { level: b.visibility_level as VisibilityLevel, scopeId: b.visibility_scope_id },
      })),
    );
    for (const c of chunks) {
      const content_hash = chunkHash(c);
      wanted.set(`${c.sourceKind}|${c.sourceId}|${content_hash}`, {
        world_id: worldId,
        source_kind: c.sourceKind,
        source_id: c.sourceId,
        content: c.content,
        content_hash,
        visibility_level: c.visibility.level,
        visibility_scope_id: c.visibility.scopeId,
      });
    }
  }

  // Les sources de ces fiches : leurs blocs texte vivants.
  const sourceIds = blocks.map((b) => b.id);
  const existing = since ? await listChunkKeysForSources(supabase, worldId, sourceIds) : [];
  const existingKeys = new Set(existing.map((k) => `${k.source_kind}|${k.source_id}|${k.content_hash}`));
  const stale = existing.filter((k) => !wanted.has(`${k.source_kind}|${k.source_id}|${k.content_hash}`)).map((k) => k.id);
  const fresh = [...wanted.entries()].filter(([key]) => !existingKeys.has(key)).map(([, row]) => row);

  if (stale.length > 0) await deleteChunksByIds(supabase, stale);
  if (fresh.length > 0) await insertChunks(supabase, fresh);
  return { inserted: fresh.length, deleted: stale.length };
}
