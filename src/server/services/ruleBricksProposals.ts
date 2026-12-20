import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { ruleTextFromBlocks, zRuleBricksProposalPayload, type RuleBricksProposal } from "@/src/core/ai/ruleBricksProposal";
import type { AiProvider } from "@/src/server/ai/provider";
import { proposeRuleBricksFromText } from "@/src/server/ai/ruleBricks";
import { getAiProposalById, insertAiProposal, updateAiProposalPayload, updateAiProposalStatus } from "@/src/server/repos/aiProposals";
import { getWorldDefaultRulesetId } from "@/src/server/repos/worlds";
import { getRuleEntryForWorld, listEntriesInRulesetChain } from "@/src/server/services/rules";
import { listDeclaredResources, savePlayableBlocks, type PlayableBlocksInput } from "@/src/server/services/rulePlayableBlocks";

type TypedClient = SupabaseClient<Database>;

export type ProposeRuleBricksResult =
  | { ok: true; proposalId: string; blocks: RuleBricksProposal }
  | { ok: false; reason: "not_found" | "no_text" | "official_base" }
  /** Le modèle n'a pas tenu après deux tentatives : la proposition est rangée `failed`, avec ses erreurs. */
  | { ok: false; reason: "model_failed"; proposalId: string; problems: string[] };

/**
 * V3.2-270 — « Proposer depuis le texte » : le modèle lit la règle et
 * propose ses briques. Rien n'est écrit dans le ruleset (règle absolue 9) :
 * la proposition est rangée dans `ai_proposals` (`set_rule_blocks`,
 * `pending`), et ne s'applique qu'après relecture (`applyRuleBricksProposal`).
 *
 * Coût base : une fiche, les ressources déclarées et la liste des règles de
 * la chaîne (celle que l'éditeur charge déjà), une insertion. Coût IA : un
 * ou deux appels (`structure_rule`), journalisés par `runAiCompletion`.
 */
export async function proposeRuleBricksForEntry(
  supabase: TypedClient,
  provider: AiProvider,
  params: { worldId: string; userId: string; entryKey: string; locale: Locale }
): Promise<ProposeRuleBricksResult> {
  const rulesetId = await getWorldDefaultRulesetId(supabase, params.worldId);
  if (!rulesetId) return { ok: false, reason: "not_found" };
  const entry = await getRuleEntryForWorld(supabase, params.worldId, params.entryKey, params.locale);
  if (!entry) return { ok: false, reason: "not_found" };
  // Sans variante, rien ne pourra s'écrire (règle 18) : inutile de payer un appel de modèle.
  if (entry.isOfficialBase) return { ok: false, reason: "official_base" };
  const ruleText = ruleTextFromBlocks(entry.blocks);
  if (ruleText.trim() === "") return { ok: false, reason: "no_text" };

  const [declarees, regles] = await Promise.all([listDeclaredResources(supabase, { worldId: params.worldId, locale: params.locale }), listEntriesInRulesetChain(supabase, rulesetId, params.locale)]);
  // Les ressources de CETTE règle se redéclarent dans la proposition : on ne les offre pas comme « déjà connues ».
  const autres = (declarees ?? []).filter((r) => r.entryKey !== params.entryKey);
  const etats = regles.filter((r) => r.entryType === "condition").map((r) => ({ key: r.key, label: r.name }));

  const outcome = await proposeRuleBricksFromText(
    supabase,
    provider,
    { userId: params.userId },
    {
      name: entry.name,
      entryKey: params.entryKey,
      ruleText,
      resources: autres.map((r) => ({ key: r.key, label: r.label })),
      conditions: etats,
      knownResourceKeys: new Set(autres.map((r) => r.key)),
      knownConditionKeys: new Set(etats.map((e) => e.key)),
      knownEntryKeys: new Set(regles.map((r) => r.key)),
    }
  );

  if (!outcome.ok) {
    const row = await insertAiProposal(supabase, {
      worldId: params.worldId,
      campaignId: null,
      kind: "set_rule_blocks",
      targetEntityId: null,
      payload: { entryKey: params.entryKey } as Json,
      status: "failed",
      validationErrors: outcome.problems as unknown as Json,
    });
    return { ok: false, reason: "model_failed", proposalId: row.id, problems: outcome.problems };
  }

  const row = await insertAiProposal(supabase, {
    worldId: params.worldId,
    campaignId: null,
    kind: "set_rule_blocks",
    targetEntityId: null,
    payload: { entryKey: params.entryKey, blocks: outcome.proposal } as unknown as Json,
    status: "pending",
  });
  return { ok: true, proposalId: row.id, blocks: outcome.proposal };
}

export type ResolveRuleBricksResult =
  | { ok: true }
  | { ok: false; reason: "not_found" | "not_pending" | "no_variant" | "invalid"; message?: string };

async function pendingProposal(supabase: TypedClient, params: { proposalId: string; worldId: string; entryKey: string }) {
  const proposal = await getAiProposalById(supabase, params.proposalId);
  if (!proposal || proposal.kind !== "set_rule_blocks" || proposal.worldId !== params.worldId) return { ok: false as const, reason: "not_found" as const };
  const payload = zRuleBricksProposalPayload.safeParse(proposal.payload);
  if (!payload.success || payload.data.entryKey !== params.entryKey) return { ok: false as const, reason: "not_found" as const };
  if (proposal.status !== "pending") return { ok: false as const, reason: "not_pending" as const };
  return { ok: true as const, proposal, payload: payload.data };
}

/**
 * V3.2-270 — la relecture faite, la personne enregistre depuis l'éditeur :
 * les briques (la proposition, ou ce qu'elle en a fait) s'écrivent par le
 * chemin ordinaire `savePlayableBlocks` (variante seulement, revalidées),
 * puis la proposition passe `applied`. Quand la personne a corrigé, la
 * proposition garde les deux : `blocks` (le modèle) et `applied` (écrit).
 */
export async function applyRuleBricksProposal(
  supabase: TypedClient,
  params: { proposalId: string; worldId: string; userId: string; entryKey: string; blocks: PlayableBlocksInput }
): Promise<ResolveRuleBricksResult> {
  const found = await pendingProposal(supabase, params);
  if (!found.ok) return found;
  const saved = await savePlayableBlocks(supabase, { worldId: params.worldId, entryKey: params.entryKey, blocks: params.blocks });
  if (!saved.ok) return saved;
  const corrige = JSON.stringify(params.blocks) !== JSON.stringify(found.payload.blocks);
  if (corrige) await updateAiProposalPayload(supabase, { id: found.proposal.id, payload: { ...found.payload, applied: params.blocks } as unknown as Json });
  await updateAiProposalStatus(supabase, { id: found.proposal.id, status: "applied", reviewedBy: params.userId, appliedAt: new Date().toISOString() });
  return { ok: true };
}

/**
 * V4-63 — la proposition relue dans l'éditeur de fiche (un sort) : la fiche
 * s'est écrite par la route de l'éditeur ; ici la proposition passe
 * `applied`, avec ce qui a réellement été écrit (`ecrit`).
 */
export async function marquerPropositionAppliquee(
  supabase: TypedClient,
  params: { proposalId: string; worldId: string; userId: string; entryKey: string; ecrit: Record<string, unknown> }
): Promise<ResolveRuleBricksResult> {
  const found = await pendingProposal(supabase, params);
  if (!found.ok) return found;
  await updateAiProposalPayload(supabase, { id: found.proposal.id, payload: { ...found.payload, applied: params.ecrit } as unknown as Json });
  await updateAiProposalStatus(supabase, { id: found.proposal.id, status: "applied", reviewedBy: params.userId, appliedAt: new Date().toISOString() });
  return { ok: true };
}

/** « Rejeter » : rien n'est écrit, la proposition passe `rejected` (sa ligne reste). */
export async function rejectRuleBricksProposal(
  supabase: TypedClient,
  params: { proposalId: string; worldId: string; userId: string; entryKey: string }
): Promise<ResolveRuleBricksResult> {
  const found = await pendingProposal(supabase, params);
  if (!found.ok) return found;
  await updateAiProposalStatus(supabase, { id: found.proposal.id, status: "rejected", reviewedBy: params.userId });
  return { ok: true };
}

