import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";

type TypedClient = SupabaseClient<Database>;

/**
 * V3.2-261 (ADR 0143) — l'index du wiki pour la recherche sémantique
 * (`chunks`, `embedding_queue`, SCHEMA.md §17). Écriture réservée aux
 * administrateurs du monde par la RLS (migration `20261208120000_rag_du_wiki`) ;
 * lecture : membre du monde ET visibilité du chunk.
 */

/** PostgREST rend 1 000 lignes au plus par requête : on lit par pages. */
const PAGE = 1000;
/** Une liste d'identifiants dans l'URL reste courte. */
const PAR_LOT = 150;

function lots<T>(items: readonly T[], taille: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += taille) out.push(items.slice(i, i + taille));
  return out;
}

/** Un vecteur au format texte de pgvector (`[0.1,0.2,…]`). */
export function vecteurPg(v: readonly number[]): string {
  return `[${v.join(",")}]`;
}

/** La date du dernier chunk écrit pour ce monde : le repère de la synchronisation. */
export async function latestChunkAt(supabase: TypedClient, worldId: string): Promise<string | null> {
  const { data, error } = await supabase.from("chunks").select("created_at").eq("world_id", worldId).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (error) throw new Error(error.message);
  return data?.created_at ?? null;
}

export interface EntityForIndex {
  id: string;
  name: string;
  entity_kind: string;
  deleted_at: string | null;
}

/** Les fiches du monde modifiées depuis `sinceIso` (toutes sans repère), corbeille comprise. */
export async function listEntitiesChangedSince(supabase: TypedClient, worldId: string, sinceIso: string | null): Promise<EntityForIndex[]> {
  const out: EntityForIndex[] = [];
  for (let from = 0; ; from += PAGE) {
    let q = supabase.from("entities").select("id, name, entity_kind, deleted_at").eq("world_id", worldId);
    if (sinceIso) q = q.gt("updated_at", sinceIso);
    const { data, error } = await q.order("id").range(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if ((data ?? []).length < PAGE) return out;
  }
}

/** Les fiches dont un bloc texte a changé depuis `sinceIso`. */
export async function listEntityIdsWithTextChangedSince(supabase: TypedClient, worldId: string, sinceIso: string): Promise<string[]> {
  const ids = new Set<string>();
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from("blocks")
      .select("entity_id, entities!inner(world_id)")
      .eq("block_type", "text")
      .eq("entities.world_id", worldId)
      .gt("updated_at", sinceIso)
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    for (const row of data ?? []) ids.add(row.entity_id);
    if ((data ?? []).length < PAGE) return [...ids];
  }
}

export async function listEntitiesForIndex(supabase: TypedClient, entityIds: readonly string[]): Promise<EntityForIndex[]> {
  const out: EntityForIndex[] = [];
  for (const lot of lots(entityIds, PAR_LOT)) {
    const { data, error } = await supabase.from("entities").select("id, name, entity_kind, deleted_at").in("id", lot);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
  }
  return out;
}

export interface TextBlockForIndex {
  id: string;
  entity_id: string;
  data: Json;
  visibility_level: string;
  visibility_scope_id: string | null;
}

export async function listTextBlocksForEntities(supabase: TypedClient, entityIds: readonly string[]): Promise<TextBlockForIndex[]> {
  const out: TextBlockForIndex[] = [];
  for (const lot of lots(entityIds, PAR_LOT)) {
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await supabase
        .from("blocks")
        .select("id, entity_id, data, visibility_level, visibility_scope_id")
        .eq("block_type", "text")
        .in("entity_id", lot)
        .order("id")
        .range(from, from + PAGE - 1);
      if (error) throw new Error(error.message);
      out.push(...(data ?? []));
      if ((data ?? []).length < PAGE) break;
    }
  }
  return out;
}

export interface ChunkKey {
  id: string;
  source_kind: string;
  source_id: string;
  content_hash: string;
}

export async function listChunkKeysForSources(supabase: TypedClient, worldId: string, sourceIds: readonly string[]): Promise<ChunkKey[]> {
  const out: ChunkKey[] = [];
  for (const lot of lots(sourceIds, PAR_LOT)) {
    const { data, error } = await supabase.from("chunks").select("id, source_kind, source_id, content_hash").eq("world_id", worldId).in("source_id", lot);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
  }
  return out;
}

export interface NewChunk {
  world_id: string;
  source_kind: string;
  source_id: string;
  content: string;
  content_hash: string;
  visibility_level: string;
  visibility_scope_id: string | null;
}

/** Le déclencheur de la base met chaque chunk inséré dans la file d'embeddings. */
export async function insertChunks(supabase: TypedClient, rows: readonly NewChunk[]): Promise<void> {
  for (const lot of lots(rows, 500)) {
    const { error } = await supabase.from("chunks").insert(lot);
    if (error) throw new Error(error.message);
  }
}

export async function deleteChunksByIds(supabase: TypedClient, ids: readonly string[]): Promise<void> {
  for (const lot of lots(ids, PAR_LOT)) {
    const { error } = await supabase.from("chunks").delete().in("id", lot);
    if (error) throw new Error(error.message);
  }
}

export interface PendingEmbedding {
  queueId: number;
  attempts: number;
  chunk: NewChunk & { id: string };
}

/** Au-delà, un chunk reste hors de la recherche plutôt que de coûter un appel à chaque tour. */
export const MAX_ATTEMPTS = 5;

export async function listPendingEmbeddings(supabase: TypedClient, worldId: string, limit: number): Promise<PendingEmbedding[]> {
  const { data, error } = await supabase
    .from("embedding_queue")
    .select("id, attempts, chunks!inner(id, world_id, source_kind, source_id, content, content_hash, visibility_level, visibility_scope_id)")
    .eq("chunks.world_id", worldId)
    .lt("attempts", MAX_ATTEMPTS)
    .order("id")
    .limit(limit);
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => {
    const c = (Array.isArray(row.chunks) ? row.chunks[0] : row.chunks) as PendingEmbedding["chunk"];
    return { queueId: row.id, attempts: row.attempts, chunk: c };
  });
}

/**
 * Pose les vecteurs en UNE requête (upsert sur l'identifiant, toutes les
 * colonnes obligatoires reprises telles quelles), puis vide la file de ces
 * chunks en une seconde.
 */
export async function saveEmbeddings(
  supabase: TypedClient,
  items: ReadonlyArray<{ queueId: number; chunk: PendingEmbedding["chunk"]; vector: readonly number[] }>,
  model: string,
): Promise<void> {
  if (items.length === 0) return;
  const now = new Date().toISOString();
  const { error } = await supabase
    .from("chunks")
    .upsert(items.map(({ chunk, vector }) => ({ ...chunk, embedding: vecteurPg(vector), embedding_model: model, embedded_at: now })), { onConflict: "id" });
  if (error) throw new Error(error.message);
  const { error: e2 } = await supabase.from("embedding_queue").delete().in("id", items.map((i) => i.queueId));
  if (e2) throw new Error(e2.message);
}

export async function markEmbeddingFailures(supabase: TypedClient, items: ReadonlyArray<{ queueId: number; attempts: number }>, message: string): Promise<void> {
  const last_error = message.slice(0, 500);
  await Promise.all(
    items.map(async ({ queueId, attempts }) => {
      const { error } = await supabase.from("embedding_queue").update({ attempts: attempts + 1, last_error }).eq("id", queueId);
      if (error) throw new Error(error.message);
    }),
  );
}

/**
 * ADR 0143 §3 — changer de modèle, c'est réindexer : quand la file est vide,
 * remet dans la file un lot de chunks encodés par un autre modèle. L'ancien
 * vecteur reste en place jusqu'au nouveau (la recherche ne compare qu'avec
 * le modèle de la question).
 */
export async function requeueOtherModel(supabase: TypedClient, worldId: string, model: string, limit: number): Promise<number> {
  const { data, error } = await supabase.from("chunks").select("id").eq("world_id", worldId).not("embedding", "is", null).neq("embedding_model", model).limit(limit);
  if (error) throw new Error(error.message);
  const ids = (data ?? []).map((r) => r.id);
  if (ids.length === 0) return 0;
  const { error: e2 } = await supabase.from("embedding_queue").insert(ids.map((chunk_id) => ({ chunk_id })));
  if (e2) throw new Error(e2.message);
  return ids.length;
}

export interface MatchedChunk {
  id: string;
  source_kind: string;
  source_id: string;
  content: string;
  visibility_level: string;
  visibility_scope_id: string | null;
  distance: number;
}

export async function matchChunks(supabase: TypedClient, params: { worldId: string; vector: readonly number[]; model: string; limit: number }): Promise<MatchedChunk[]> {
  const { data, error } = await supabase.rpc("match_chunks", { p_world_id: params.worldId, p_query: vecteurPg(params.vector), p_model: params.model, p_limit: params.limit });
  if (error) throw new Error(error.message);
  return data ?? [];
}

export interface ChunkSourceBlock {
  id: string;
  entity_id: string;
  visibility_level: string;
  visibility_scope_id: string | null;
  /** La fiche est à la corbeille : le bloc existe encore, mais ne se cite pas. */
  entity_deleted: boolean;
}

/** Les blocs qui existent encore parmi ceux-ci, sous la RLS de l'appelant. */
export async function listChunkSourceBlocks(supabase: TypedClient, blockIds: readonly string[]): Promise<ChunkSourceBlock[]> {
  const out: ChunkSourceBlock[] = [];
  for (const lot of lots([...new Set(blockIds)], PAR_LOT)) {
    const { data, error } = await supabase.from("blocks").select("id, entity_id, visibility_level, visibility_scope_id, entities!inner(deleted_at)").in("id", lot);
    if (error) throw new Error(error.message);
    for (const row of data ?? []) {
      const e = (Array.isArray(row.entities) ? row.entities[0] : row.entities) as { deleted_at: string | null } | null;
      out.push({ id: row.id, entity_id: row.entity_id, visibility_level: row.visibility_level, visibility_scope_id: row.visibility_scope_id, entity_deleted: !!e?.deleted_at });
    }
  }
  return out;
}
