import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { AiProviderError, type AiProvider, type CompletionResult } from "./provider";

/** V4-18 — un récit diffusé passe par la même porte que les autres : une ligne d'`ai_usage_log` par appel, coupé ou non (règle 13). */
const journal = vi.fn<(s: unknown, ligne: { outputTokens: number }) => Promise<void>>(async () => undefined);
vi.mock("server-only", () => ({}));
vi.mock("./rateLimit", () => ({ checkAiRateLimit: async () => ({ allowed: true }) }));
vi.mock("@/src/server/repos/aiUsage", () => ({ PURPOSES_HORS_LIMITE: [], insertAiUsageLog: journal }));
const { runAiCompletion } = await import("./callAi");

const appel = (flux: AiProvider["completeEnFlux"], surMorceau: (t: string) => void = () => {}) =>
  runAiCompletion({} as SupabaseClient<Database>, { model: "m", completeEnFlux: flux } as AiProvider, { userId: "u", campaignId: "c", purpose: "solo_turn" }, { messages: [] }, undefined, surMorceau);
const resultat = (r: Partial<CompletionResult>): CompletionResult => ({ text: "", toolCalls: [], inputTokens: 0, outputTokens: 0, cachedTokens: 0, ...r });

beforeEach(() => journal.mockClear());

describe("runAiCompletion, au fil de l'eau", () => {
  it("passe les morceaux et journalise une fois", async () => {
    const recus: string[] = [];
    await appel(async (_r, sur) => (sur("Oui."), resultat({ text: "Oui.", outputTokens: 3 })), (t) => recus.push(t));
    expect(recus).toEqual(["Oui."]);
    expect(journal.mock.calls.map((c) => c[1].outputTokens)).toEqual([3]);
  });

  it("journalise un flux coupé en route, et un flux qui n'a rien rendu", async () => {
    await appel(async () => resultat({ text: "Ou", outputTokens: 1, coupe: "delai" }));
    await expect(appel(() => Promise.reject(new AiProviderError("delai", "silence")))).rejects.toMatchObject({ raison: "delai" });
    expect(journal.mock.calls.map((c) => c[1].outputTokens)).toEqual([1, 0]);
  });
});
