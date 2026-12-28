import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { AiProvider, CompletionRequest, CompletionResult } from "./provider";
import { aSonTour, rangDuMotif, type RangDAppel } from "./fileLocale";
import { checkAiRateLimit } from "./rateLimit";
import { mesurer } from "@/lib/mesure/chrono";
import { PURPOSES_HORS_LIMITE, insertAiUsageLog, type AiUsagePurpose } from "@/src/server/repos/aiUsage";

type TypedClient = SupabaseClient<Database>;

export class AiRateLimitError extends Error {
  constructor(public readonly retryAfterMs: number) {
    super("Limite d'appels IA atteinte, réessayez plus tard.");
    this.name = "AiRateLimitError";
  }
}

export interface AiCallContext {
  userId: string;
  campaignId: string | null;
  purpose: AiUsagePurpose;
  /** V4-26 — la place dans la file d'un modèle local, quand le motif ne suffit pas à la dire (`rangDuMotif`). */
  rang?: RangDAppel;
}

/**
 * V4-26 — Vers un modèle local, l'appel attend son tour ; vers un modèle
 * distant, il part. L'attente est DANS l'appel journalisé (un abandon laisse
 * sa ligne, règle 13), mais hors de sa durée mesurée.
 */
function jouer<T>(provider: AiProvider, context: AiCallContext, appel: (ceder?: AbortSignal) => Promise<T>): Promise<T> {
  const mesure = (ceder?: AbortSignal) => mesurer("ia", context.purpose, () => appel(ceder));
  return provider.file === undefined ? mesure() : aSonTour(provider.file, context.rang ?? rangDuMotif(context.purpose), mesure);
}

/**
 * Journalise systematiquement dans `ai_usage_log`, meme si `call` echoue —
 * "ai_usage_log ecrit a chaque appel, sans exception" (V1-F1). L'erreur
 * d'origine de `call` est propagee telle quelle apres journalisation, jamais
 * masquee par un `finally` qui renverrait a la place.
 */
async function withAiUsageLogging<T>(
  supabase: TypedClient,
  provider: AiProvider,
  context: AiCallContext,
  tokensOf: (result: T | undefined) => { inputTokens: number; outputTokens: number; cachedTokens: number },
  call: () => Promise<T>
): Promise<T> {
  let result: T | undefined;
  let thrown: unknown;
  try {
    result = await call();
  } catch (err) {
    thrown = err;
  }
  const tokens = tokensOf(result);
  await insertAiUsageLog(supabase, {
    userId: context.userId,
    campaignId: context.campaignId,
    purpose: context.purpose,
    model: provider.model,
    inputTokens: tokens.inputTokens,
    outputTokens: tokens.outputTokens,
    cachedTokens: tokens.cachedTokens,
    costMicros: 0,
  });
  if (thrown !== undefined) throw thrown;
  return result as T;
}

/**
 * Point de passage oblige pour toute completion (V1-F1). Aucun code hors de
 * `src/server/ai/` ne doit appeler `AiProvider.complete` directement
 * (CLAUDE.md regle 16 ter) : cette fonction verifie la limite de debit puis
 * journalise, que l'appel reussisse ou non.
 */
export async function runAiCompletion(
  supabase: TypedClient,
  provider: AiProvider,
  context: AiCallContext,
  request: CompletionRequest,
  limit?: number,
  /** V4-18 — reçoit le texte au fil de l'eau ; un flux coupé est journalisé comme les autres appels (règle 13). */
  surMorceau?: (texte: string) => void
): Promise<CompletionResult> {
  const decision = await checkAiRateLimit(supabase, context.userId, limit);
  if (!decision.allowed) throw new AiRateLimitError(decision.retryAfterMs ?? 0);

  return withAiUsageLogging(
    supabase,
    provider,
    context,
    (result) => ({
      inputTokens: result?.inputTokens ?? 0,
      outputTokens: result?.outputTokens ?? 0,
      cachedTokens: result?.cachedTokens ?? 0,
    }),
    // V3.2-246 : la durée de l'appel seul, sous CREADONJON_MESURE=1 (la ligne ne porte que le motif de l'appel).
    () =>
      jouer(provider, context, (signal) => {
        const demande = signal ? { ...request, signal } : request;
        return surMorceau ? provider.completeEnFlux(demande, surMorceau) : provider.complete(demande);
      })
  );
}

/** Meme garde-fous que `runAiCompletion`, pour les embeddings (V1-F1). */
export async function runAiEmbedding(
  supabase: TypedClient,
  provider: AiProvider,
  context: AiCallContext,
  texts: string[],
  limit?: number
): Promise<number[][]> {
  // V3.2-261 : un but hors limite (`embed`) ne lit pas la fenêtre ; il reste journalisé.
  if (!PURPOSES_HORS_LIMITE.includes(context.purpose)) {
    const decision = await checkAiRateLimit(supabase, context.userId, limit);
    if (!decision.allowed) throw new AiRateLimitError(decision.retryAfterMs ?? 0);
  }

  return withAiUsageLogging(
    supabase,
    provider,
    context,
    () => ({ inputTokens: 0, outputTokens: 0, cachedTokens: 0 }),
    () => jouer(provider, context, () => provider.embed(texts))
  );
}
