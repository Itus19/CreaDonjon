import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Viewer } from "@/src/core/visibility";
import { CONSIGNE_QUESTION_MJ } from "@/src/core/ai/conteuse";
import type { AiProvider, CompletionRequest } from "./provider";

/** V4-19 — Le bouton « MJ » : ce qui part au modèle, et ce qu'on garde de sa réponse. Base et modèle factices. */

let recit: Record<string, unknown> = {};
let demandes: Record<string, unknown>[] = [];
let requetes: { requete: CompletionRequest; enFlux: boolean }[] = [];
let reponse = "";
const insertSessionEvent = vi.fn(async (_s: unknown, _e: { kind: string; payload: unknown }) => ({ id: "evt-note" }));

vi.mock("server-only", () => ({}));
vi.mock("./callAi", () => ({
  runAiCompletion: async (_s: unknown, _p: unknown, _c: unknown, requete: CompletionRequest, _l: unknown, surMorceau?: unknown) => {
    requetes.push({ requete, enFlux: surMorceau !== undefined });
    return { text: reponse, inputTokens: 10, outputTokens: 5 };
  },
}));
vi.mock("@/src/server/repos/campaigns", () => ({ getCampaignTableSettingsRaw: async () => ({ recit }) }));
vi.mock("@/src/server/repos/sessions", () => ({ nextEventSeq: async () => 7, insertSessionEvent }));
vi.mock("@/src/server/services/turnContext", () => ({
  buildSoloGmQuestionContext: async (_s: unknown, p: Record<string, unknown>) => {
    demandes.push(p);
    return { text: "la scène" };
  },
}));

const { askSoloGm } = await import("./soloGmQuestion");
const demander = () =>
  askSoloGm({} as SupabaseClient<Database>, {} as AiProvider, { worldId: "w", campaignId: "c", playerEntityId: "pj", viewer: { kind: "user", userId: "u" } as unknown as Viewer, userId: "u", sessionId: "s", question: "Où suis-je ?" });

beforeEach(() => {
  recit = {};
  demandes = [];
  requetes = [];
  reponse = "Tu es à l'auberge.";
  insertSessionEvent.mockClear();
});

describe("askSoloGm", () => {
  it("la consigne courte, le contexte de la scène, sans réflexion et au fil de l'eau", async () => {
    await demander();
    expect(requetes[0]!.requete.messages).toEqual([
      { role: "system", content: CONSIGNE_QUESTION_MJ },
      { role: "user", content: "la scène" },
    ]);
    expect(requetes[0]!.requete.disableThinking).toBe(true);
    expect(requetes[0]!.enFlux).toBe(true);
  });

  it("le contexte suit le cran de la partie", async () => {
    for (const cran of ["petit", "moyen", "grand"]) {
      recit = { cran };
      await demander();
    }
    expect(demandes.map((d) => d.cran)).toEqual(["petit", "moyen", "grand"]);
  });

  it("la réponse, nettoyée, est journalisée en note", async () => {
    reponse = "<think>hum</think>Tu es à l'auberge.";
    expect(await demander()).toMatchObject({ ok: true, answer: "Tu es à l'auberge." });
    expect(insertSessionEvent.mock.calls[0]![1]).toMatchObject({ kind: "note", payload: { question: "Où suis-je ?", answer: "Tu es à l'auberge." } });
  });

  it("rien d'utilisable : un échec, rien au journal", async () => {
    reponse = "<think>sans fin";
    expect(await demander()).toMatchObject({ ok: false });
    expect(insertSessionEvent).not.toHaveBeenCalled();
  });
});
