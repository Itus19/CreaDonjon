import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { OpenAiCompatibleProvider } = await import("./openAiCompatible");

/**
 * LM Studio peut exiger un jeton (« Require Authentication » : en-tête
 * `Authorization: Bearer …`). Sans jeton configuré, rien ne change ; avec un
 * jeton, chaque appel le porte. Le jeton reste côté serveur (règle 1).
 */
function fetchFactice() {
  return vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () =>
    new Response(JSON.stringify({ choices: [{ message: { content: "ok" } }], data: [{ embedding: [1] }], usage: { prompt_tokens: 1, completion_tokens: 1 } }), { status: 200 })
  );
}
const enTetes = (f: ReturnType<typeof fetchFactice>, i = 0) => (f.mock.calls[i]![1].headers ?? {}) as Record<string, string>;

afterEach(() => vi.unstubAllGlobals());

describe("OpenAiCompatibleProvider — jeton d'accès", () => {
  it("sans jeton : aucun en-tête Authorization", async () => {
    const f = fetchFactice();
    vi.stubGlobal("fetch", f);
    await new OpenAiCompatibleProvider({ baseUrl: "http://x/v1", model: "m" }).complete({ messages: [{ role: "user", content: "a" }] });
    expect(enTetes(f).Authorization).toBeUndefined();
  });

  it("avec un jeton : Bearer sur la complétion et sur les plongements", async () => {
    const f = fetchFactice();
    vi.stubGlobal("fetch", f);
    const p = new OpenAiCompatibleProvider({ baseUrl: "http://x/v1", model: "m", apiKey: "jeton-factice" });
    await p.complete({ messages: [{ role: "user", content: "a" }] });
    await p.embed(["a"]);
    expect(enTetes(f, 0).Authorization).toBe("Bearer jeton-factice");
    expect(enTetes(f, 1).Authorization).toBe("Bearer jeton-factice");
  });
});

/**
 * ADR 0103 — l'adresse vient de l'utilisateur et notre serveur l'appelle :
 * aucune redirection suivie, un délai, et une raison lisible quand le
 * fournisseur refuse (crédit épuisé, clé fausse).
 */
describe("OpenAiCompatibleProvider — gardes d'un fournisseur distant", () => {
  const demande = { messages: [{ role: "user" as const, content: "a" }] };

  it("ne suit aucune redirection et borne la durée de l'appel", async () => {
    const f = fetchFactice();
    vi.stubGlobal("fetch", f);
    await new OpenAiCompatibleProvider({ baseUrl: "https://x.exemple/v1", model: "m" }).complete(demande);
    expect(f.mock.calls[0]![1].redirect).toBe("manual");
    expect(f.mock.calls[0]![1].signal).toBeInstanceOf(AbortSignal);
  });

  it("une redirection est un échec, jamais suivie", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 302, headers: { location: "http://169.254.169.254/" } })));
    await expect(new OpenAiCompatibleProvider({ baseUrl: "https://x.exemple/v1", model: "m" }).complete(demande)).rejects.toMatchObject({ raison: "echec" });
  });

  it("un quota épuisé remonte comme tel", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response('{"error":{"code":"insufficient_quota"}}', { status: 429 })));
    await expect(new OpenAiCompatibleProvider({ baseUrl: "https://x.exemple/v1", model: "m" }).complete(demande)).rejects.toMatchObject({ raison: "quota" });
  });

  it("le refus porte la phrase du fournisseur, pour l'écran", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response('{"object":"error","message":"You need a subscription to access this API."}', { status: 402 })));
    await expect(new OpenAiCompatibleProvider({ baseUrl: "https://x.exemple/v1", model: "m" }).complete(demande)).rejects.toMatchObject({
      raison: "quota",
      detail: "402 : You need a subscription to access this API.",
    });
  });

  it("un délai dépassé remonte comme tel", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new DOMException("trop long", "TimeoutError"); }));
    await expect(new OpenAiCompatibleProvider({ baseUrl: "https://x.exemple/v1", model: "m" }).complete(demande)).rejects.toMatchObject({ raison: "delai" });
  });

  it("se dit local ou distant selon son adresse", () => {
    expect(new OpenAiCompatibleProvider({ baseUrl: "http://localhost:1234/v1", model: "m" }).capabilities().isLocal).toBe(true);
    expect(new OpenAiCompatibleProvider({ baseUrl: "https://api.venice.ai/api/v1", model: "m" }).capabilities().isLocal).toBe(false);
  });

  it("retire un /chat/completions collé en trop à la fin de l'adresse", async () => {
    const f = fetchFactice();
    vi.stubGlobal("fetch", f);
    await new OpenAiCompatibleProvider({ baseUrl: "https://openrouter.ai/api/v1/chat/completions/", model: "m" }).complete(demande);
    expect(f.mock.calls[0]![0]).toBe("https://openrouter.ai/api/v1/chat/completions");
  });

  it("un modèle inconnu ou inadapté remonte comme une requête refusée, pas un fournisseur injoignable", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response('{"error":{"message":"No endpoints found"}}', { status: 404 })));
    await expect(new OpenAiCompatibleProvider({ baseUrl: "https://x.exemple/v1", model: "m" }).complete(demande)).rejects.toMatchObject({ raison: "refusee" });
  });
});

/**
 * V3.2-102 — en local, la réponse d'un appel à outil unique est contrainte
 * par le schéma JSON de l'outil ; elle revient quand même en appel d'outil.
 */
describe("OpenAiCompatibleProvider — sortie contrainte par schéma", () => {
  const outil = { name: "narrate_turn", description: "d", inputSchema: { type: "object", properties: { narration: { type: "string" } }, required: ["narration"] } };
  const demande = { messages: [{ role: "user" as const, content: "a" }], tools: [outil], structuredOutput: true, temperature: 0.7, maxOutputTokens: 900 };
  const corps = (f: ReturnType<typeof vi.fn>, i = 0) => JSON.parse((f.mock.calls[i]![1] as RequestInit).body as string) as Record<string, unknown>;
  const reponse = (content: string, status = 200) => new Response(JSON.stringify({ choices: [{ message: { content } }], usage: { prompt_tokens: 3, completion_tokens: 2 } }), { status });

  it("local : response_format json_schema, sans outils, et le JSON revient en appel d'outil", async () => {
    const f = vi.fn(async () => reponse('{"narration":"Il pleut."}'));
    vi.stubGlobal("fetch", f);
    const r = await new OpenAiCompatibleProvider({ baseUrl: "http://localhost:1234/v1", model: "m" }).complete(demande);
    const b = corps(f);
    expect(b.response_format).toEqual({ type: "json_schema", json_schema: { name: "narrate_turn", strict: true, schema: outil.inputSchema } });
    expect(b.tools).toBeUndefined();
    expect(b.temperature).toBe(0.7);
    expect(b.max_tokens).toBe(900);
    expect(r.toolCalls).toEqual([{ name: "narrate_turn", input: { narration: "Il pleut." } }]);
    expect(r.inputTokens).toBe(3);
  });

  it("un raisonnement laissé dans le contenu et une clôture Markdown sont retirés", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => reponse('<think>je réfléchis</think>\n```json\n{"narration":"Oui."}\n```')));
    const r = await new OpenAiCompatibleProvider({ baseUrl: "http://localhost:1234/v1", model: "m" }).complete(demande);
    expect(r.toolCalls[0]?.input).toEqual({ narration: "Oui." });
  });

  it("un contenu illisible : aucun appel d'outil, comme une sortie invalide", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => reponse("Il pleut.")));
    const r = await new OpenAiCompatibleProvider({ baseUrl: "http://localhost:1234/v1", model: "m" }).complete(demande);
    expect(r.toolCalls).toEqual([]);
  });

  it("un serveur qui refuse response_format (400) : l'appel reprend en outil", async () => {
    const f = vi.fn<(url: string, init: RequestInit) => Promise<Response>>()
      .mockResolvedValueOnce(new Response("response_format non supporté", { status: 400 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: "", tool_calls: [{ function: { name: "narrate_turn", arguments: '{"narration":"Non."}' } }] } }] }), { status: 200 }));
    vi.stubGlobal("fetch", f);
    vi.spyOn(console, "error").mockImplementation(() => {});
    const r = await new OpenAiCompatibleProvider({ baseUrl: "http://localhost:1234/v1", model: "m" }).complete(demande);
    expect(f).toHaveBeenCalledTimes(2);
    expect(corps(f, 1).tools).toBeDefined();
    expect(corps(f, 1).response_format).toBeUndefined();
    expect(r.toolCalls[0]?.input).toEqual({ narration: "Non." });
  });

  it("distant : l'appel d'outil reste, sans response_format", async () => {
    const f = vi.fn(async () => reponse(""));
    vi.stubGlobal("fetch", f);
    await new OpenAiCompatibleProvider({ baseUrl: "https://api.exemple.com/v1", model: "m" }).complete(demande);
    expect(corps(f).response_format).toBeUndefined();
    expect(corps(f).tools).toBeDefined();
  });
});

/**
 * V3.2-272 (ADR 0145) — un classement ou un récit demandent une réponse sans
 * « réflexion » : en local seulement, et sans jamais perdre l'appel si le
 * serveur refuse ces champs.
 */
describe("OpenAiCompatibleProvider — réponse sans réflexion", () => {
  const corps = (f: ReturnType<typeof vi.fn>, i = 0) => JSON.parse((f.mock.calls[i]![1] as RequestInit).body as string) as Record<string, unknown>;
  const ok = () => new Response(JSON.stringify({ choices: [{ message: { content: "ok" } }] }), { status: 200 });
  const demande = { messages: [{ role: "user" as const, content: "a" }], disableThinking: true };

  it("local : la requête demande une réponse sans réflexion", async () => {
    const f = vi.fn(async () => ok());
    vi.stubGlobal("fetch", f);
    await new OpenAiCompatibleProvider({ baseUrl: "http://localhost:1234/v1", model: "m" }).complete(demande);
    expect(corps(f).chat_template_kwargs).toEqual({ enable_thinking: false });
    expect(corps(f).reasoning_effort).toBe("none");
  });

  it("sans la demande, rien ne change", async () => {
    const f = vi.fn(async () => ok());
    vi.stubGlobal("fetch", f);
    await new OpenAiCompatibleProvider({ baseUrl: "http://localhost:1234/v1", model: "m" }).complete({ messages: demande.messages });
    expect(corps(f).chat_template_kwargs).toBeUndefined();
    expect(corps(f).reasoning_effort).toBeUndefined();
  });

  it("distant : aucun de ces champs, qu'un fournisseur distant refuserait", async () => {
    const f = vi.fn(async () => ok());
    vi.stubGlobal("fetch", f);
    await new OpenAiCompatibleProvider({ baseUrl: "https://api.exemple.com/v1", model: "m" }).complete(demande);
    expect(corps(f).chat_template_kwargs).toBeUndefined();
    expect(corps(f).reasoning_effort).toBeUndefined();
  });

  it("un serveur qui les refuse (400) : l'appel repart sans eux, et les appels suivants aussi", async () => {
    const f = vi.fn<(url: string, init: RequestInit) => Promise<Response>>()
      .mockResolvedValueOnce(new Response("unknown field reasoning_effort", { status: 400 }))
      .mockResolvedValueOnce(ok())
      .mockResolvedValueOnce(ok());
    vi.stubGlobal("fetch", f);
    vi.spyOn(console, "error").mockImplementation(() => {});
    const p = new OpenAiCompatibleProvider({ baseUrl: "http://localhost:1234/v1", model: "m" });
    const r = await p.complete(demande);
    expect(r.text).toBe("ok");
    expect(corps(f, 1).chat_template_kwargs).toBeUndefined();
    await p.complete(demande);
    expect(f).toHaveBeenCalledTimes(3);
    expect(corps(f, 2).reasoning_effort).toBeUndefined();
  });
});
