import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { zTextProposal, textProposalToolSchema } from "@/src/core/ai/writingProposal";
import { messagesProseHistoire, OUTIL_PROSE_HISTOIRE, verifierProseHistoire } from "@/src/core/ai/histoireProse";
import type { AiProvider } from "./provider";
import { runAiCompletion } from "./callAi";
import { insertAiProposal, type AiProposalRow } from "@/src/server/repos/aiProposals";

type TypedClient = SupabaseClient<Database>;

export interface HistoireProseContext {
  worldId: string;
  entityId: string;
  userId: string;
}

/**
 * V3.2-194 (PR 3) — la prose de la section « Histoire », sur demande du MJ.
 * Même chemin que l'assistance rédactionnelle (V1-F3) : une proposition
 * `update_block` en attente, relue par le MJ (« Accepter » l'ajoute à la fin
 * du bloc, réservée au MJ comme le reste de la section). Une prose qui cite
 * une année ou un nom absent de la liste est écrite `rejected`, avec ce
 * qu'elle a inventé : jamais un silence (règle 9).
 *
 * Un seul appel d'outil retenu : la section n'a qu'une prose à proposer.
 * Coût : un appel d'IA (`assist_writing`, `ai_usage_log` écrit par
 * `runAiCompletion`), une insertion dans `ai_proposals`.
 */
export async function proposeHistoireProse(
  supabase: TypedClient,
  provider: AiProvider,
  context: HistoireProseContext,
  blockId: string,
  lignes: readonly string[],
  consigne: string
): Promise<AiProposalRow[]> {
  const result = await runAiCompletion(
    supabase,
    provider,
    { userId: context.userId, campaignId: null, purpose: "assist_writing" },
    {
      messages: messagesProseHistoire(lignes, consigne),
      tools: [{ name: OUTIL_PROSE_HISTOIRE, description: "Propose la prose de l'histoire", inputSchema: textProposalToolSchema }],
    }
  );

  const call = result.toolCalls.find((tc) => tc.name === OUTIL_PROSE_HISTOIRE);
  const base = { worldId: context.worldId, campaignId: null, kind: "update_block" as const, targetEntityId: context.entityId };
  if (!call) {
    return [await insertAiProposal(supabase, { ...base, payload: { blockId, raw: result.text } as Json, status: "rejected", validationErrors: { reason: "no_tool_call" } as Json })];
  }
  const parsed = zTextProposal.safeParse(call.input);
  if (!parsed.success) {
    return [
      await insertAiProposal(supabase, {
        ...base,
        payload: { blockId, raw: call.input } as Json,
        status: "rejected",
        validationErrors: { reason: "invalid", issues: parsed.error.issues } as unknown as Json,
      }),
    ];
  }
  const verdict = verifierProseHistoire(parsed.data.text, lignes);
  return [
    await insertAiProposal(supabase, {
      ...base,
      payload: { blockId, text: parsed.data.text, visibility: "gm" } as Json,
      status: verdict.ok ? "pending" : "rejected",
      validationErrors: verdict.ok ? null : ({ reason: "invented_fact", annees: verdict.annees, noms: verdict.noms } as Json),
    }),
  ];
}
