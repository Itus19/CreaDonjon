import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { AiProvider, CompletionRequest, CompletionResult } from "./provider";

/** V4-26 — vers un modèle local, une demande à la fois, le récit d'abord ; chaque appel laisse sa ligne (règle 13). */
const journal = vi.fn<(s: unknown, ligne: { purpose: string; outputTokens: number }) => Promise<void>>(async () => undefined);
vi.mock("server-only", () => ({}));
vi.mock("./rateLimit", () => ({ checkAiRateLimit: async () => ({ allowed: true }) }));
vi.mock("@/src/server/repos/aiUsage", () => ({ PURPOSES_HORS_LIMITE: ["solo_classify", "embed"], insertAiUsageLog: journal }));
const { runAiCompletion, runAiEmbedding } = await import("./callAi");
const { ModeleOccupeError } = await import("./fileLocale");

type Motif = Parameters<typeof runAiCompletion>[2]["purpose"];
const VIDE: CompletionResult = { text: "", toolCalls: [], inputTokens: 1, outputTokens: 1, cachedTokens: 0 };
const base = {} as SupabaseClient<Database>;

let partis: string[];
let finir: Map<string, () => void>;
let numero = 0;
/** Un modèle qui note chaque départ et ne répond que quand le test le dit. */
function modele(file?: string): AiProvider {
  const jouer = (nom: string, signal?: AbortSignal) =>
    new Promise<CompletionResult>((resolve, reject) => {
      partis.push(nom);
      finir.set(nom, () => resolve(VIDE));
      signal?.addEventListener("abort", () => reject(new Error("coupé")));
    });
  return {
    model: "m",
    ...(file ? { file } : {}),
    complete: (r: CompletionRequest) => jouer(r.messages[0]!.content, r.signal),
    completeEnFlux: (r: CompletionRequest) => jouer(r.messages[0]!.content, r.signal),
    embed: async (textes) => (await jouer(textes[0]!), textes.map(() => [0])),
    capabilities: () => ({ toolCalls: true, contextWindow: 1, embedDim: 1, isLocal: file !== undefined }),
  };
}
const appel = (p: AiProvider, purpose: Motif, nom: string = purpose) => {
  const promesse = runAiCompletion(base, p, { userId: "u", campaignId: "c", purpose }, { messages: [{ role: "user", content: nom }] });
  promesse.catch(() => undefined); // le test lit l'issue lui-même, plus tard
  return promesse;
};
const souffler = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => {
  vi.useFakeTimers();
  journal.mockClear();
  partis = [];
  finir = new Map();
  numero += 1;
});

describe("la file d'un modèle local", () => {
  it("deux appels partent l'un après l'autre, le récit d'abord", async () => {
    const p = modele(`hote:${numero}`);
    const question = appel(p, "solo_gm_question");
    await souffler();
    const ecriture = appel(p, "assist_writing");
    const portrait = appel(p, "generate_npc");
    const recit = appel(p, "solo_turn");
    await souffler();
    expect(partis).toEqual(["solo_gm_question"]);

    for (const [fini, attendus] of [
      ["solo_gm_question", ["solo_gm_question", "solo_turn"]],
      ["solo_turn", ["solo_gm_question", "solo_turn", "assist_writing"]],
      ["assist_writing", ["solo_gm_question", "solo_turn", "assist_writing", "generate_npc"]],
    ] as const) {
      finir.get(fini)!();
      await souffler();
      expect(partis).toEqual(attendus);
    }
    finir.get("generate_npc")!();
    await Promise.all([question, ecriture, portrait, recit]);
    expect(journal).toHaveBeenCalledTimes(4);
  });

  it("un travail de fond en cours cède sa place au récit, et reste journalisé", async () => {
    const p = modele(`hote:${numero}`);
    const portrait = appel(p, "generate_npc");
    await souffler();
    const recit = appel(p, "solo_turn");
    await expect(portrait).rejects.toBeInstanceOf(ModeleOccupeError);
    await souffler();
    expect(partis).toEqual(["generate_npc", "solo_turn"]);
    finir.get("solo_turn")!();
    await recit;
    expect(journal.mock.calls.map((c) => [c[1].purpose, c[1].outputTokens])).toEqual([["generate_npc", 0], ["solo_turn", 1]]);
  });

  it("un appel qui attend trop s'abandonne et laisse sa ligne ; le récit, lui, attend", async () => {
    const p = modele(`hote:${numero}`);
    const premier = appel(p, "solo_turn", "premier");
    await souffler();
    const habillage = appel(p, "dress_intrigue");
    const second = appel(p, "solo_turn", "second");
    await vi.advanceTimersByTimeAsync(170_000);
    await expect(habillage).rejects.toMatchObject({ raison: "delai" });
    expect(journal.mock.calls.map((c) => [c[1].purpose, c[1].outputTokens])).toEqual([["dress_intrigue", 0]]);
    finir.get("premier")!();
    await souffler();
    expect(partis).toEqual(["premier", "second"]);
    finir.get("second")!();
    await Promise.all([premier, second]);
  });

  it("une panne libère la file", async () => {
    const p = { ...modele(`hote:${numero}`), complete: () => Promise.reject(new Error("panne")) };
    await expect(appel(p, "solo_gm_question")).rejects.toThrow("panne");
    await expect(appel(p, "solo_turn")).rejects.toThrow("panne");
  });

  it("l'encodage du même serveur attend aussi, sauf la recherche du tour, qui passe avec le récit", async () => {
    const p = modele(`hote:${numero}`);
    const question = appel(p, "solo_gm_question");
    await souffler();
    const lot = runAiEmbedding(base, p, { userId: "u", campaignId: "c", purpose: "embed" }, ["lot"]);
    const recherche = runAiEmbedding(base, p, { userId: "u", campaignId: "c", purpose: "embed", rang: "recit" }, ["recherche"]);
    await souffler();
    finir.get("solo_gm_question")!();
    await souffler();
    expect(partis).toEqual(["solo_gm_question", "recherche"]);
    finir.get("recherche")!();
    await souffler();
    finir.get("lot")!();
    await Promise.all([question, lot, recherche]);
  });

  it("un fournisseur distant n'a pas de file", async () => {
    const p = modele();
    const deux = [appel(p, "generate_npc"), appel(p, "solo_turn")];
    await souffler();
    expect(partis).toEqual(["generate_npc", "solo_turn"]);
    for (const f of finir.values()) f();
    await Promise.all(deux);
  });
});
