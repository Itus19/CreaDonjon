import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";

type TypedClient = SupabaseClient<Database>;

/**
 * Valeurs documentees par SCHEMA.md §16.3 — pas une contrainte CHECK en
 * base, un ensemble ferme cote application. `assist_writing` ajoute par
 * V1-F3 : aucune des cinq valeurs d'origine ne correspondait a l'assistance
 * redactionnelle (texte narratif d'un bloc, distinct de `structure_rule`
 * qui produit une structure de regle). `generator_prose` ajoute par V2-J1 :
 * un emplacement `prose` de generateur compose (taverne/echoppe/PNJ...) —
 * distinct de `generate_npc` (reserve au PNJ generateur complet a base de
 * `rule_query`, specs/outils-mj.md §3, hors de ce ticket). `solo_gm_question`
 * ajoute par V3-D4 : le bouton MJ, une question posee HORS du temps de
 * jeu — distinct de `solo_turn`, qui ne journalise que la narration d'un
 * tour reellement joue.
 */
export type AiUsagePurpose =
  | "solo_turn"
  // V4-317 : un petit modèle récrit le texte de la plume, au cran `reformule`.
  | "solo_rephrase"
  | "solo_gm_question"
  // V3.2-23 (ADR 0113) : faut-il un jet ? Un appel court avant chaque tour libre.
  | "solo_classify"
  // ADR 0124 : l'épilogue d'une partie solo, une fois par mort.
  | "solo_epilogue"
  // V3.2-111 : l'habillage d'une intrigue née (nom, phrase, libellés d'indices).
  | "dress_intrigue"
  | "generate_npc"
  | "structure_rule"
  | "embed"
  | "summarize"
  | "assist_writing"
  | "generator_prose";

export interface AiUsageLogEntry {
  userId: string | null;
  campaignId: string | null;
  purpose: AiUsagePurpose;
  model: string;
  inputTokens: number;
  outputTokens: number;
  cachedTokens: number;
  costMicros: number;
}

/** Ecriture systematique (V1-F1) : "a creer des le premier appel d'API, pas quand la facture surprend" (SCHEMA.md §16.3). */
export async function insertAiUsageLog(supabase: TypedClient, entry: AiUsageLogEntry): Promise<void> {
  const { error } = await supabase.from("ai_usage_log").insert({
    user_id: entry.userId,
    campaign_id: entry.campaignId,
    purpose: entry.purpose,
    model: entry.model,
    input_tokens: entry.inputTokens,
    output_tokens: entry.outputTokens,
    cached_tokens: entry.cachedTokens,
    cost_micros: entry.costMicros,
  });
  if (error) throw new Error(error.message);
}

export interface AiUsageWindowStats {
  count: number;
  oldestCreatedAt: string | null;
}

/** Fenetre glissante pour la limite de debit (V1-F1) — index deja pose sur (user_id, created_at desc) par la migration 009. */
/**
 * V3.2-24 (choix de l'auteur, 26 novembre) : les appels qui ne comptent pas
 * dans la limite de débit. Le classement « faut-il un jet ? » est court, ne
 * produit aucun texte, et doublerait sinon le coût de chaque tour libre. Il
 * reste journalisé comme les autres (règle 13).
 *
 * V3.2-261 : l'embedding non plus (une question par tour, un lot du wiki
 * après) ; `runAiEmbedding` ne lit même pas la fenêtre pour lui.
 */
export const PURPOSES_HORS_LIMITE: readonly AiUsagePurpose[] = ["solo_classify", "embed"];

export async function getAiUsageWindowStats(
  supabase: TypedClient,
  userId: string,
  sinceIso: string
): Promise<AiUsageWindowStats> {
  const { data, error } = await supabase
    .from("ai_usage_log")
    .select("created_at")
    .eq("user_id", userId)
    .gte("created_at", sinceIso)
    .not("purpose", "in", `(${PURPOSES_HORS_LIMITE.join(",")})`)
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  const rows = data ?? [];
  return { count: rows.length, oldestCreatedAt: rows[0]?.created_at ?? null };
}

/** V4-17 — Les derniers appels de récit d'un compte, du plus récent au plus ancien : un appel perdu (délai dépassé) y est aussi, avec zéro jeton (règle 13). */
export async function listDerniersAppelsDuRecit(supabase: TypedClient, userId: string, limit: number): Promise<{ model: string; outputTokens: number }[]> {
  const { data, error } = await supabase
    .from("ai_usage_log")
    .select("model, output_tokens")
    .eq("user_id", userId)
    .eq("purpose", "solo_turn")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return data.map((l) => ({ model: l.model, outputTokens: l.output_tokens }));
}
