import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { AiProvider } from "./provider";

const insertAiProposal = vi.fn(async (_s: unknown, row: Record<string, unknown>) => ({ id: "p1", ...row }));
const runAiCompletion = vi.fn();
vi.mock("@/src/server/repos/aiProposals", () => ({ insertAiProposal: (s: unknown, r: Record<string, unknown>) => insertAiProposal(s, r) }));
vi.mock("./callAi", () => ({ runAiCompletion: (...args: unknown[]) => runAiCompletion(...args) }));

const { proposeHistoireProse } = await import("./histoireProse");

const supabase = {} as SupabaseClient<Database>;
const provider = {} as AiProvider;
const ctx = { worldId: "w", entityId: "e", userId: "u" };
const lignes = ["An 312 : Fondation de Vieille-Tour.", "An 701 : Prise par Corvène."];

function reponse(text: string) {
  runAiCompletion.mockResolvedValueOnce({ text: "", toolCalls: [{ name: "propose_text", input: { text } }] });
}

describe("proposeHistoireProse", () => {
  beforeEach(() => insertAiProposal.mockClear());

  it("une prose fidèle devient une proposition en attente, réservée au MJ", async () => {
    reponse("Vieille-Tour fut fondée en 312, puis Corvène la prit en 701.");
    await proposeHistoireProse(supabase, provider, ctx, "b", lignes, "Sobre.");
    expect(insertAiProposal.mock.calls[0]?.[1]).toMatchObject({ status: "pending", kind: "update_block", payload: { blockId: "b", visibility: "gm" } });
  });

  it("la proposition qui invente une date est refusée, avec ce qu'elle invente", async () => {
    reponse("Vieille-Tour fut fondée en 312 et brûla en 455.");
    await proposeHistoireProse(supabase, provider, ctx, "b", lignes, "Sobre.");
    expect(insertAiProposal.mock.calls[0]?.[1]).toMatchObject({ status: "rejected", validationErrors: { reason: "invented_fact", annees: ["455"], noms: [] } });
  });
});
