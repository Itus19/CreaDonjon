import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { buildNpcPortraitMessages, validerPortrait, type NpcPortraitInput } from "@/src/core/ai/npcPortrait";
import type { AiProvider } from "./provider";
import { runAiCompletion } from "./callAi";

type TypedClient = SupabaseClient<Database>;

/** `texte` : tout ce que le modèle a rendu, pour la trace ; `apparence` : ce qui a passé le contrôle, ou `null`. */
export type PortraitDraft = { apparence: string | null; errors: string[] };

/**
 * V4-31 (ADR 0148) — Le portrait romancé d'un PNJ, en texte simple, d'après les
 * traits que le moteur a tirés. S'il en contredit un, il est refusé et refait
 * une fois, avec la raison ; ensuite l'appelant prend le gabarit.
 *
 * Chaque appel est journalisé, échec compris (`generate_npc`, règle 13). Une
 * panne remonte à l'appelant, qui sait si le modèle était seulement occupé.
 */
export async function draftNpcPortrait(supabase: TypedClient, provider: AiProvider, params: { userId: string; campaignId: string; input: NpcPortraitInput }): Promise<PortraitDraft> {
  let errors: string[] = [];
  for (let essai = 0; essai < 2; essai++) {
    const result = await runAiCompletion(
      supabase,
      provider,
      { userId: params.userId, campaignId: params.campaignId, purpose: "generate_npc" },
      { messages: buildNpcPortraitMessages(params.input, errors), maxOutputTokens: 500, temperature: 0.7, disableThinking: true }
    );
    const check = validerPortrait(result.text, params.input.mots);
    if (check.ok) return { apparence: check.apparence, errors: [] };
    errors = check.errors;
  }
  return { apparence: null, errors };
}
