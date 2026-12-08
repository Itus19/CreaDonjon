import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import {
  RULE_BRICKS_TOOL_NAME,
  checkRuleBricks,
  ruleBricksSystemPrompt,
  ruleBricksToolSchema,
  ruleBricksUserPrompt,
  zRuleBricksProposal,
  type RuleBricksContext,
  type RuleBricksProposal,
} from "@/src/core/ai/ruleBricksProposal";
import type { AiCompletionMessage, AiProvider } from "./provider";
import { runAiCompletion } from "./callAi";

type TypedClient = SupabaseClient<Database>;

/** Deux tentatives, comme l'arme (specs/regles-couche.md §5.1) : la seconde reçoit les erreurs de la première. */
const MAX_ATTEMPTS = 2;

export type RuleBricksOutcome =
  | { ok: true; proposal: RuleBricksProposal }
  /** `problems` : les dernières erreurs (forme ou métier), gardées dans la proposition `failed`. */
  | { ok: false; problems: string[] };

export interface RuleBricksInput extends RuleBricksContext {
  name: string;
  entryKey: string;
  resources: readonly { key: string; label: string }[];
  conditions: readonly { key: string; label: string }[];
}

/**
 * V3.2-270 — le modèle lit le texte d'une règle et propose ses briques.
 * Appel d'outil (jamais du JSON extrait de prose) → Zod → validation
 * métier (`checkRuleBricks`) → en cas d'échec, les erreurs repartent au
 * modèle pour une seconde tentative, puis on rend la main. Chaque appel
 * passe par `runAiCompletion` : limite de débit et `ai_usage_log`
 * (règle 13) sont garantis là. Rien n'est écrit ici (règle 9) : le service
 * range la proposition dans `ai_proposals`.
 */
export async function proposeRuleBricksFromText(
  supabase: TypedClient,
  provider: AiProvider,
  context: { userId: string },
  input: RuleBricksInput
): Promise<RuleBricksOutcome> {
  const messages: AiCompletionMessage[] = [
    { role: "system", content: ruleBricksSystemPrompt() },
    { role: "user", content: ruleBricksUserPrompt(input) },
  ];
  const tool = { name: RULE_BRICKS_TOOL_NAME, description: "Propose les briques jouables d'une règle", inputSchema: ruleBricksToolSchema() };
  let problems: string[] = ["Le modèle n'a rien proposé."];

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const result = await runAiCompletion(supabase, provider, { userId: context.userId, campaignId: null, purpose: "structure_rule" }, { messages, tools: [tool] });

    const call = result.toolCalls.find((tc) => tc.name === RULE_BRICKS_TOOL_NAME);
    if (!call) {
      problems = ["Le modèle a répondu en texte au lieu d'appeler l'outil."];
      messages.push({ role: "assistant", content: result.text || "(aucun appel d'outil)" });
      messages.push({ role: "user", content: `Tu dois appeler l'outil ${RULE_BRICKS_TOOL_NAME}, pas répondre en texte. Réessaie.` });
      continue;
    }

    const parsed = zRuleBricksProposal.safeParse(call.input);
    problems = parsed.success
      ? checkRuleBricks(parsed.data, input)
      : parsed.error.issues.slice(0, 12).map((issue) => `${issue.path.join(".") || "(racine)"} : ${issue.message}`);
    if (parsed.success && problems.length === 0) return { ok: true, proposal: parsed.data };

    messages.push({ role: "assistant", content: JSON.stringify(call.input) });
    messages.push({ role: "user", content: `Ta proposition ne tient pas : ${problems.join(" ; ")}. Corrige-la et rappelle l'outil ${RULE_BRICKS_TOOL_NAME}.` });
  }

  return { ok: false, problems };
}
