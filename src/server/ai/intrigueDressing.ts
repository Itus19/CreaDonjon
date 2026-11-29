import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { DRESSING_TOOL, buildDressingMessages, dressingToolSchema, validateDressing, type DressingInput, type IntrigueDressing } from "@/src/core/intrigues/dressing";
import type { AiProvider } from "./provider";
import { runAiCompletion } from "./callAi";

type TypedClient = SupabaseClient<Database>;

export interface DressingAttempt {
  raw: unknown;
  errors: string[];
}

/**
 * V3.2-111 — L'IA habille une intrigue née : un nom, une phrase, un libellé
 * par indice (`src/core/intrigues/dressing.ts`). Une nouvelle tentative au
 * plus, avec les raisons du refus. Chaque appel est journalisé, échec
 * compris (règle 13, `runAiCompletion`).
 *
 * **Ne bloque jamais l'intrigue.** Fournisseur injoignable, limite de débit,
 * réponse refusée deux fois : `dressing: null`, et l'intrigue garde les
 * libellés du gabarit. Les tentatives reviennent pour `ai_proposals`
 * (règle 9), que le service écrit.
 *
 * Contexte : le gabarit, la ville et les noms du casting, vrais noms
 * compris. La sortie est réservée au MJ (règle 11).
 */
export async function habillerIntrigue(
  supabase: TypedClient,
  provider: AiProvider,
  params: { userId: string; campaignId: string | null; input: DressingInput }
): Promise<{ dressing: IntrigueDressing | null; attempts: DressingAttempt[] }> {
  const attempts: DressingAttempt[] = [];
  for (let i = 0; i < 2; i++) {
    const { system, user } = buildDressingMessages(params.input, attempts.at(-1)?.errors ?? []);
    try {
      const result = await runAiCompletion(
        supabase,
        provider,
        { userId: params.userId, campaignId: params.campaignId, purpose: "dress_intrigue" },
        {
          messages: [
            { role: "system", content: system },
            { role: "user", content: user },
          ],
          tools: [{ name: DRESSING_TOOL, description: "Donner un nom, une phrase et les libellés d'indices d'une intrigue.", inputSchema: dressingToolSchema(params.input.template) }],
          // Un modèle qui réfléchit compte ses pensées dans ce plafond (V3.2-102).
          maxOutputTokens: 2048,
          temperature: 0.7,
          structuredOutput: true,
        }
      );
      const raw = result.toolCalls.find((c) => c.name === DRESSING_TOOL)?.input ?? result.text.slice(0, 500);
      const check = validateDressing(raw, params.input);
      if (check.ok) {
        attempts.push({ raw, errors: [] });
        return { dressing: check.dressing, attempts };
      }
      attempts.push({ raw, errors: check.errors });
    } catch (erreur) {
      console.error("Habillage d'intrigue impossible, libellés du gabarit gardés", erreur);
      attempts.push({ raw: null, errors: ["appel impossible"] });
      break;
    }
  }
  return { dressing: null, attempts };
}
