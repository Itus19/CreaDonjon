import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { keepVisibleChunks, type ChunkSourceKind, type LiveBlock } from "@/src/core/rag/chunks";
import type { VisibilityContext, VisibilityLevel, Viewer } from "@/src/core/visibility";
import { deleteChunksByIds, listChunkSourceBlocks, listPendingEmbeddings, markEmbeddingFailures, matchChunks, requeueOtherModel, saveEmbeddings } from "@/src/server/repos/chunks";
import { syncWorldChunks } from "@/src/server/services/wikiIndex";
import { runAiEmbedding } from "./callAi";
import { ModeleOccupeError } from "./fileLocale";
import type { AiProvider } from "./provider";
import { resolveEmbeddingProviderForUser } from "./resolveProvider";

type TypedClient = SupabaseClient<Database>;

/** ADR 0143 §1 : la dimension figée par le schéma (`chunks.embedding vector(1024)`). */
export const EMBEDDING_DIM = 1024;
/** Un pas d'indexation reste court : il passe après un tour, sur le même modèle local que le récit. */
const LOT_D_INDEXATION = 16;
/** Ce que la recherche demande à la base avant de filtrer par lecteur. */
const CANDIDATS = 24;

export class EmbeddingDimensionError extends Error {
  constructor(public readonly recue: number) {
    super(`Le modèle d'embedding rend des vecteurs de ${recue} dimensions ; le schéma en attend ${EMBEDDING_DIM} (ADR 0143).`);
    this.name = "EmbeddingDimensionError";
  }
}

/** ADR 0143 §2 : un vecteur d'une autre taille est refusé, jamais tronqué ni complété. */
function verifierDimensions(vectors: readonly number[][], attendus: number): void {
  if (vectors.length !== attendus) throw new Error(`Le modèle d'embedding a rendu ${vectors.length} vecteurs pour ${attendus} textes.`);
  for (const v of vectors) if (v.length !== EMBEDDING_DIM) throw new EmbeddingDimensionError(v.length);
}

/**
 * V3.2-261 — un pas d'indexation du monde : synchroniser les chunks avec le
 * wiki, puis encoder un lot de la file. Best-effort pour l'appelant ; un échec
 * d'encodage est noté sur les lignes de la file (au plus `MAX_ATTEMPTS`
 * essais) et journalisé dans `ai_usage_log` par `runAiEmbedding` (règle 13).
 *
 * Coût (docs/QUOTAS.md) : la synchronisation (deux lectures quand rien n'a
 * changé), une lecture de la file, et quand elle a du travail un appel
 * d'embedding, une écriture des vecteurs et une suppression dans la file.
 */
export async function indexWorldStep(supabase: TypedClient, params: { worldId: string; userId: string; campaignId: string | null }): Promise<{ embedded: number }> {
  const embedder = await resolveEmbeddingProviderForUser(supabase, params.userId);
  if (!embedder) return { embedded: 0 };
  return indexWorldStepWith(supabase, embedder, params);
}

/** Le même pas, avec un fournisseur déjà résolu (et un faux dans les tests d'intégration). */
export async function indexWorldStepWith(supabase: TypedClient, embedder: AiProvider, params: { worldId: string; userId: string; campaignId: string | null }): Promise<{ embedded: number }> {
  await syncWorldChunks(supabase, params.worldId);

  let pending = await listPendingEmbeddings(supabase, params.worldId, LOT_D_INDEXATION);
  if (pending.length === 0) {
    const remis = await requeueOtherModel(supabase, params.worldId, embedder.model, LOT_D_INDEXATION);
    if (remis === 0) return { embedded: 0 };
    pending = await listPendingEmbeddings(supabase, params.worldId, LOT_D_INDEXATION);
  }
  if (pending.length === 0) return { embedded: 0 };

  let vectors: number[][];
  try {
    vectors = await runAiEmbedding(supabase, embedder, { userId: params.userId, campaignId: params.campaignId, purpose: "embed" }, pending.map((p) => p.chunk.content));
    verifierDimensions(vectors, pending.length);
  } catch (erreur) {
    // V4-26 : le modèle était pris par autre chose. Rien n'a été essayé, le lot garde ses essais et repart au tour suivant.
    if (erreur instanceof ModeleOccupeError) return { embedded: 0 };
    await markEmbeddingFailures(supabase, pending.map((p) => ({ queueId: p.queueId, attempts: p.attempts })), erreur instanceof Error ? erreur.message : String(erreur));
    throw erreur;
  }
  await saveEmbeddings(supabase, pending.map((p, i) => ({ queueId: p.queueId, chunk: p.chunk, vector: vectors[i]! })), embedder.model);
  return { embedded: pending.length };
}

export interface WikiSearchParams {
  worldId: string;
  campaignId: string;
  userId: string;
  /** Le lecteur de la SORTIE (règle 11) : en solo, le joueur, jamais le MJ. */
  viewer: Viewer;
  query: string;
  /** Les fiches que ce lecteur connaît (brouillard du solo) ; `null` pour ne pas borner. Lu seulement si la recherche a lieu. */
  knownEntityIds: () => Promise<ReadonlySet<string> | null>;
  /** Les fiches déjà dans le contexte (le lieu, les présents) : rien à redire. */
  excludeEntityIds: ReadonlySet<string>;
  limit: number;
}

/**
 * V3.2-261 — les passages du wiki les plus utiles à cette question, déjà
 * filtrés pour le lecteur de la sortie. La recherche sémantique, puis
 * `keepVisibleChunks` (chunk, bloc vivant, fiches connues). Sans modèle
 * d'embedding déclaré : rien, et aucune requête de plus (ADR 0143 §5). Les passages sont rendus bruts ; `ragContextPart` les
 * encadre avant le prompt.
 *
 * Coût : une lecture des fournisseurs, un appel d'embedding, la recherche,
 * une lecture des blocs trouvés.
 */
export async function searchWikiPassages(supabase: TypedClient, params: WikiSearchParams): Promise<string[]> {
  const query = params.query.trim().slice(0, 2000);
  if (!query) return [];
  const embedder = await resolveEmbeddingProviderForUser(supabase, params.userId);
  // ADR 0143 §5 : sans modèle d'embedding, pas de recherche — le contexte reste celui d'avant.
  if (!embedder) return [];
  return searchWikiPassagesWith(supabase, embedder, params);
}

/** La recherche, avec un fournisseur déjà résolu (et un faux dans les tests d'intégration). */
export async function searchWikiPassagesWith(supabase: TypedClient, embedder: AiProvider, params: WikiSearchParams): Promise<string[]> {
  const query = params.query.trim().slice(0, 2000);
  if (!query) return [];
  const vectors = await runAiEmbedding(supabase, embedder, { userId: params.userId, campaignId: params.campaignId, purpose: "embed", rang: "recit" }, [query]);
  verifierDimensions(vectors, 1);
  const matched = await matchChunks(supabase, { worldId: params.worldId, vector: vectors[0]!, model: embedder.model, limit: CANDIDATS });
  if (matched.length === 0) return [];

  const blocks = await listChunkSourceBlocks(supabase, matched.map((m) => m.source_id));
  const existants = new Set(blocks.map((b) => b.id));
  const liveBlocks = new Map<string, LiveBlock>(
    blocks.filter((b) => !b.entity_deleted).map((b) => [b.id, { entityId: b.entity_id, visibility: { level: b.visibility_level as VisibilityLevel, scopeId: b.visibility_scope_id } }]),
  );

  // Les chunks d'un bloc disparu : retirés au passage. Ceux d'une fiche à la
  // corbeille restent (elle peut revenir), simplement écartés.
  const orphelins = matched.filter((m) => !existants.has(m.source_id)).map((m) => m.id);
  if (orphelins.length > 0) {
    await deleteChunksByIds(supabase, orphelins).catch((erreur: unknown) => console.error("Chunks orphelins non retirés", params.worldId, erreur));
  }

  const ctx: VisibilityContext = { campaignId: params.campaignId };
  const candidates = matched
    .filter((m) => !orphelins.includes(m.id))
    .map((m) => ({ id: m.id, sourceKind: m.source_kind as ChunkSourceKind, sourceId: m.source_id, content: m.content, visibility: { level: m.visibility_level as VisibilityLevel, scopeId: m.visibility_scope_id } }));
  const kept = keepVisibleChunks(candidates, params.viewer, ctx, liveBlocks, await params.knownEntityIds());
  return kept
    .filter((k) => !params.excludeEntityIds.has(k.entityId))
    .slice(0, params.limit)
    .map((k) => k.content);
}
