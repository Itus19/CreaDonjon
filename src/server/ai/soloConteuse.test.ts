import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Viewer } from "@/src/core/visibility";
import { OpenAiCompatibleProvider } from "./adapters/openAiCompatible";

/**
 * V4-17 (ADR 0148) — Le récit en texte simple, du réglage de la partie à la
 * requête HTTP : ce qui part au modèle, et ce qui n'est jamais fait de sa
 * réponse. La base est factice ; l'adaptateur est le vrai, `fetch` est épié.
 */

let recit: Record<string, unknown> = {};
let contextes: Record<string, unknown>[] = [];
const espions = {
  insertSessionEvent: vi.fn(async () => ({ id: "evt-recit" })),
  recordSketch: vi.fn(async () => undefined),
  demande: vi.fn(async () => undefined),
  avance: vi.fn(async () => null),
  revelerNomsDits: vi.fn(async () => undefined),
  revelerEsquisses: vi.fn(async () => undefined),
};

vi.mock("server-only", () => ({}));
vi.mock("./callAi", () => ({ AiRateLimitError: class extends Error {}, runAiCompletion: async (_s: unknown, provider: OpenAiCompatibleProvider, _c: unknown, requete: Parameters<OpenAiCompatibleProvider["complete"]>[0], _l: unknown, surMorceau?: (t: string) => void) => (surMorceau ? provider.completeEnFlux(requete, surMorceau) : provider.complete(requete)) }));
vi.mock("@/src/server/repos/campaigns", async (reel) => ({ ...(await reel<object>()), getCampaignTableSettingsRaw: async () => ({ recit }) }));
vi.mock("@/src/server/repos/sessions", async (reel) => ({ ...(await reel<object>()), nextEventSeq: async () => 7, insertSessionEvent: espions.insertSessionEvent }));
vi.mock("@/src/server/services/turnContext", () => ({
  buildSoloTurnContext: async (_s: unknown, p: { conteuse?: string }) => {
    contextes.push(p);
    return { text: "le contexte du tour", npcIds: [], knownEntityIds: [], recentNarrations: [], addressedNpcId: "esquisse-1", addressedIsQuestion: true, npcs: [{ id: "esquisse-1", name: "Une rousse", attitudeLabel: null, zone: "near" }], trueNames: [{ entityId: "e", trueName: "Mabelle" }], offerableQuestIds: [], questSteps: [], intrigueStates: [], menaceStates: [], cityId: null, intrigueTokens: [], schedulePlaceIds: [], absents: [], wikiRooms: [], playerName: "Perrin" };
  },
}));
vi.mock("@/src/server/services/sceneSketches", () => ({ drawSketchForScene: vi.fn(), recordSketchSpeechAndMaybeAnchor: espions.recordSketch, revelerEsquissesNommees: espions.revelerEsquisses }));
vi.mock("@/src/server/services/nomPourLaTable", () => ({ revelerNomsDits: espions.revelerNomsDits }));
vi.mock("@/src/server/services/demandeApresRecit", () => ({ demanderDeLAideApresLeRecit: espions.demande }));
vi.mock("@/src/server/services/narrationScene", () => ({ advanceSceneAfterNarration: espions.avance }));

const { narrateSoloTurn } = await import("./soloNarration");

const REPONSE = "Mabelle, c'est son nom, te confie une quête et te tend une clef.";
let corps: Record<string, unknown>[] = [];
let reponse = REPONSE;

const supabase = {} as SupabaseClient<Database>;
const provider = new OpenAiCompatibleProvider({ baseUrl: "http://localhost:1234/v1", model: "petit-modele" });
const params = {
  worldId: "w",
  campaignId: "c",
  playerEntityId: "pj",
  viewer: { kind: "user", userId: "u" } as unknown as Viewer,
  userId: "u",
  sessionId: "s",
  fromEventId: "evt-tour",
  playerAction: "« Bonsoir, la rousse ! »",
  facts: ["Un fait"],
  changes: [],
  hints: [],
};

beforeEach(() => {
  corps = [];
  contextes = [];
  reponse = REPONSE;
  for (const e of Object.values(espions)) e.mockClear();
  vi.stubGlobal("fetch", async (_url: string, init: { body: string }) => {
    corps.push(JSON.parse(init.body) as Record<string, unknown>);
    return new Response(JSON.stringify({ choices: [{ message: { content: reponse } }], usage: { prompt_tokens: 900, completion_tokens: 120 } }), { status: 200, headers: { "content-type": "application/json" } });
  });
});

/** Tout ce que le tour fait au jeu après le récit, sans le texte ni la durée. */
function effets() {
  return [espions.recordSketch, espions.demande, espions.avance].map((e) => (e.mock.calls as unknown[][]).map((appel) => appel.slice(1)));
}

describe("le récit en texte simple", () => {
  it.each(["petit", "moyen", "grand"])("au cran %s : un seul appel, ni outil ni schéma", async (cran) => {
    recit = { cran, ia_propose: false };
    const outcome = await narrateSoloTurn(supabase, provider, params);
    expect(outcome).toMatchObject({ ok: true, narration: REPONSE, texteSimple: true });
    expect(outcome.npcReaction).toBeUndefined();
    expect(corps).toHaveLength(1);
    for (const cle of ["tools", "tool_choice", "response_format"]) expect(corps[0]).not.toHaveProperty(cle);
    expect(contextes).toEqual([expect.objectContaining({ conteuse: cran })]);
  });

  it("le même tour fait la même chose au jeu aux trois crans ; seuls le contexte et la longueur changent", async () => {
    const parCran = [];
    for (const cran of ["petit", "moyen", "grand"]) {
      for (const e of Object.values(espions)) e.mockClear();
      recit = { cran, ia_propose: false };
      await narrateSoloTurn(supabase, provider, params);
      parCran.push(effets());
    }
    expect(parCran[0]!.map((appels) => appels.length)).toEqual([1, 1, 1]);
    expect(parCran[1]).toEqual(parCran[0]);
    expect(parCran[2]).toEqual(parCran[0]);
    const consignes = corps.map((c) => (c.messages as { content: string }[])[0]!.content);
    expect(new Set(consignes).size).toBe(3);
    expect(new Set(corps.map((c) => c.max_tokens)).size).toBe(3);
  });

  it("rien du texte reçu ne devient une donnée : il n'est que journalisé et affiché", async () => {
    recit = { cran: "petit" };
    await narrateSoloTurn(supabase, provider, params);
    const avec = effets();
    expect(espions.insertSessionEvent).toHaveBeenCalledTimes(1);
    expect((espions.insertSessionEvent.mock.calls as unknown[][])[0]![1]).toMatchObject({
      kind: "narration",
      payload: { from_event: "evt-tour", text: REPONSE, npc_reaction: null, mesure: { modele: "petit-modele", jetons: 120 } },
    });
    // Le vrai nom écrit par le modèle ne révèle personne.
    expect(espions.revelerNomsDits).not.toHaveBeenCalled();
    expect(espions.revelerEsquisses).not.toHaveBeenCalled();
    expect(JSON.stringify(avec)).not.toContain("Mabelle, c'est");

    // Un tout autre texte, même un JSON de l'ancien récit : exactement les mêmes effets.
    for (const e of Object.values(espions)) e.mockClear();
    reponse = '{"narration":"x","new_quest":{"title":"Piège"},"npc_feelings":[]}';
    await narrateSoloTurn(supabase, provider, params);
    expect(effets()).toEqual(avec);
  });

  it("un récit vide est un échec : rien n'est écrit", async () => {
    recit = { cran: "petit" };
    reponse = "<think>rien</think>";
    expect(await narrateSoloTurn(supabase, provider, params)).toMatchObject({ ok: false });
    expect(espions.insertSessionEvent).not.toHaveBeenCalled();
  });

  it("« raconter autrement » ne redemande pas d'aide", async () => {
    recit = { cran: "petit" };
    await narrateSoloTurn(supabase, provider, { ...params, npcCheckAllowed: false });
    expect(espions.demande).not.toHaveBeenCalled();
  });

  it("le cran grand où l'IA propose garde l'ancien récit structuré, réglage lu à chaque tour", async () => {
    recit = { cran: "recit" };
    reponse = JSON.stringify({ narration: "Elle rit." });
    const outcome = await narrateSoloTurn(supabase, provider, params);
    expect(corps[0]).toHaveProperty("response_format");
    expect(contextes[0]).not.toHaveProperty("conteuse");
    expect(outcome.texteSimple).toBeUndefined();
    expect((espions.insertSessionEvent.mock.calls as unknown[][])[0]![1]).toMatchObject({ payload: { mesure: { modele: "petit-modele" } } });
    // Le tour suivant, le cran changé en cours de partie vaut aussitôt.
    recit = { cran: "petit" };
    reponse = "Elle rit encore.";
    expect((await narrateSoloTurn(supabase, provider, params)).narration).toBe(reponse);
    expect(corps.at(-1)).not.toHaveProperty("response_format");
  });
});

describe("le récit s'écrit sous les yeux (V4-18)", () => {
  const evenement = (texte: string) => `data: ${JSON.stringify({ choices: [{ delta: { content: texte } }] })}\n\n`;
  /** Un modèle qu'on fait écrire à la main, bout par bout. */
  function modeleALaMain() {
    let c!: ReadableStreamDefaultController<Uint8Array>;
    const corpsDuFlux = new ReadableStream<Uint8Array>({ start: (controleur) => void (c = controleur) });
    vi.stubGlobal("fetch", async () => new Response(corpsDuFlux, { status: 200, headers: { "content-type": "text/event-stream" } }));
    const envoyer = (t: string) => c.enqueue(new TextEncoder().encode(t));
    return { envoyer, fermer: () => c.close() };
  }

  it("montre le premier morceau avant la fin de l'appel, et enregistre le texte entier une seule fois", async () => {
    recit = { cran: "petit", ia_propose: false };
    const modele = modeleALaMain();
    const morceaux: { garde: number; texte: string }[] = [];
    let fini = false;
    const tour = narrateSoloTurn(supabase, provider, { ...params, surRecit: (m) => morceaux.push(m) }).then((o) => ((fini = true), o));
    modele.envoyer(evenement("La porte"));
    await vi.waitFor(() => expect(morceaux).toEqual([{ garde: 0, texte: "La porte" }]));
    expect(fini).toBe(false);
    expect(espions.insertSessionEvent).not.toHaveBeenCalled();
    modele.envoyer(`${evenement(" cède.")}data: [DONE]\n\n`);
    await expect(tour).resolves.toMatchObject({ ok: true, narration: "La porte cède." });
    expect(espions.insertSessionEvent).toHaveBeenCalledTimes(1);
  });

  it("une coupure garde ce qui est arrivé et le note ; coupé avant tout récit, le tour dit pourquoi", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    recit = { cran: "petit", ia_propose: false };
    let modele = modeleALaMain();
    let tour = narrateSoloTurn(supabase, provider, params);
    modele.envoyer(evenement("La porte cède. Derrière, une vo"));
    modele.fermer();
    await expect(tour).resolves.toMatchObject({ ok: true, narration: "La porte cède." });
    expect((espions.insertSessionEvent.mock.calls as unknown as [unknown, { payload: object }][])[0]![1].payload).toMatchObject({ coupe: "echec" });

    modele = modeleALaMain();
    tour = narrateSoloTurn(supabase, provider, params);
    modele.envoyer(evenement("<think>hmm"));
    modele.fermer();
    await expect(tour).rejects.toMatchObject({ raison: "echec" });
  });
});
