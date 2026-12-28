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

/** V4-18 (ADR 0148, point 7) — le texte au fil de l'eau, et le silence au lieu du délai total en local. */
describe("OpenAiCompatibleProvider — réponse diffusée", () => {
  const demande = { messages: [{ role: "user" as const, content: "a" }], disableThinking: true };
  const LOCAL = "http://localhost:1234/v1";
  const DISTANT = "https://x.exemple/v1";
  const bout = (delta: object, finish: string | null = null) => `data: ${JSON.stringify({ choices: [{ delta, finish_reason: finish }] })}\n\n`;
  const pause = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

  /** Un serveur qui envoie ces bouts ; un nombre est une pause, `null` un silence sans fin. Il respecte l'abandon, comme `fetch`. */
  function serveur(etapes: (string | number | null)[], type = "text/event-stream") {
    return vi.fn(async (_url: string, init: RequestInit) => {
      const flux = new ReadableStream<Uint8Array>({
        async start(c) {
          init.signal!.addEventListener("abort", () => {
            try {
              c.error(init.signal!.reason);
            } catch {
              // catch-attendu : flux déjà fermé.
            }
          });
          for (const e of etapes) {
            if (e === null) return;
            if (typeof e === "number") await pause(e);
            else if (!init.signal!.aborted) c.enqueue(new TextEncoder().encode(e));
          }
          if (!init.signal!.aborted) c.close();
        },
      });
      return new Response(flux, { status: 200, headers: { "content-type": type } });
    });
  }

  it("rend chaque bout, assemble le texte et lit le compte, même quand une ligne est coupée en deux", async () => {
    const ligne = bout({ content: "été" });
    vi.stubGlobal("fetch", serveur([ligne.slice(0, 20), ligne.slice(20), bout({ content: " venu" }, "stop"), 'data: {"choices":[],"usage":{"prompt_tokens":900,"completion_tokens":12}}\n\n', "data: [DONE]\n\n"]));
    const recus: string[] = [];
    const r = await new OpenAiCompatibleProvider({ baseUrl: LOCAL, model: "m" }).completeEnFlux(demande, (t) => recus.push(t));
    expect(recus).toEqual(["été", " venu"]);
    expect(r).toEqual({ text: "été venu", toolCalls: [], inputTokens: 900, outputTokens: 12, cachedTokens: 0 });
  });

  it("en local, un flux lent mais continu va au bout, bien au-delà du délai total", async () => {
    vi.stubGlobal("fetch", serveur([60, ...Array.from({ length: 8 }, () => [bout({ content: "x" }), 15]).flat(), bout({}, "stop")]));
    const r = await new OpenAiCompatibleProvider({ baseUrl: LOCAL, model: "m", timeoutMs: 20, silenceMs: 60, premierMotMs: 500 }).completeEnFlux(demande, () => {});
    expect(r.text).toBe("xxxxxxxx");
    expect(r.coupe).toBeUndefined();
  });

  it("en local, un flux qui se tait s'arrête avec sa raison et garde ce qui est arrivé", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", serveur([bout({ content: "La porte" }), null]));
    const r = await new OpenAiCompatibleProvider({ baseUrl: LOCAL, model: "m", silenceMs: 40 }).completeEnFlux(demande, () => {});
    expect(r).toMatchObject({ text: "La porte", coupe: "delai", outputTokens: 1 });
  });

  it("sans un mot reçu, le silence jette avec la raison « délai »", async () => {
    vi.stubGlobal("fetch", serveur([null]));
    await expect(new OpenAiCompatibleProvider({ baseUrl: LOCAL, model: "m", premierMotMs: 40 }).completeEnFlux(demande, () => {})).rejects.toMatchObject({ raison: "delai" });
  });

  it("à distance, le délai total reste", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", serveur(Array.from({ length: 40 }, () => [bout({ content: "x" }), 10]).flat()));
    const r = await new OpenAiCompatibleProvider({ baseUrl: DISTANT, model: "m", timeoutMs: 60, silenceMs: 5000 }).completeEnFlux(demande, () => {});
    expect(r.coupe).toBe("delai");
  });

  it("une réflexion relance le silence sans entrer dans le texte", async () => {
    vi.stubGlobal("fetch", serveur([bout({ reasoning_content: "hmm" }), 30, bout({ reasoning_content: "hmm" }), 30, bout({ content: "Oui." }, "stop")]));
    const r = await new OpenAiCompatibleProvider({ baseUrl: LOCAL, model: "m", silenceMs: 50, premierMotMs: 50 }).completeEnFlux(demande, () => {});
    expect(r.text).toBe("Oui.");
  });

  it("un serveur qui refuse les champs facultatifs est rappelé sans eux, et ne les reçoit plus", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const corps: Record<string, unknown>[] = [];
    vi.stubGlobal("fetch", vi.fn(async (_u: string, init: RequestInit) => {
      const b = JSON.parse(String(init.body)) as Record<string, unknown>;
      corps.push(b);
      if ("stream_options" in b || "chat_template_kwargs" in b) return new Response("{}", { status: 422 });
      return new Response(`${bout({ content: "Oui." }, "stop")}`, { status: 200, headers: { "content-type": "text/event-stream" } });
    }));
    const p = new OpenAiCompatibleProvider({ baseUrl: LOCAL, model: "m" });
    expect((await p.completeEnFlux(demande, () => {})).text).toBe("Oui.");
    await p.completeEnFlux(demande, () => {});
    expect(corps).toHaveLength(4);
    expect(corps.every((b) => b.stream === true)).toBe(true);
  });

  it("un serveur qui ignore la diffusion rend son texte d'un bloc", async () => {
    vi.stubGlobal("fetch", serveur([JSON.stringify({ choices: [{ message: { content: "Tout." } }], usage: { prompt_tokens: 3, completion_tokens: 2 } })], "application/json"));
    const recus: string[] = [];
    const r = await new OpenAiCompatibleProvider({ baseUrl: LOCAL, model: "m" }).completeEnFlux(demande, (t) => recus.push(t));
    expect(recus).toEqual(["Tout."]);
    expect(r).toMatchObject({ text: "Tout.", inputTokens: 3, outputTokens: 2 });
  });
});
