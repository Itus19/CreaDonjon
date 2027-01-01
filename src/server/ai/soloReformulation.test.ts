import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { SessionEventRow } from "@/src/server/repos/sessions";
import { COMBAT_SOURCE } from "@/src/core/plume/combatAuJournal";
import { OpenAiCompatibleProvider } from "./adapters/openAiCompatible";

/**
 * V4-317 — Du texte de la plume au journal : ce qui part au modèle, ce qui est
 * gardé, et qu'il ne se passe rien quand le modèle manque. La base est factice ;
 * l'adaptateur et `callAi` sont les vrais, `fetch` est épié.
 */
const PLUME = "On arrive au Fanal, avant midi. Quatre personnes. Mabelle essuie une chope, l'air las.";
const BON = "Avant midi, on pousse la porte du Fanal. Quatre personnes s'y tiennent, et Mabelle, l'air las, essuie une chope.";

let fournisseur: OpenAiCompatibleProvider | null = null;
let recit: Record<string, unknown> = {};
let passages: unknown[] = [];
const insertSessionEvent = vi.fn<(s: unknown, e: { payload: Record<string, unknown> }) => Promise<{ id: string }>>(async () => ({ id: "evt-recit" }));
const insertAiUsageLog = vi.fn<(s: unknown, e: Record<string, unknown>) => Promise<void>>(async () => undefined);

vi.mock("server-only", () => ({}));
vi.mock("./resolveProvider", async (reel) => ({ ...(await reel<object>()), resolveProviderForUser: async () => fournisseur }));
vi.mock("./rateLimit", () => ({ checkAiRateLimit: async () => ({ allowed: true }) }));
vi.mock("@/src/server/repos/aiUsage", async (reel) => ({ ...(await reel<object>()), insertAiUsageLog }));
vi.mock("@/src/server/repos/campaigns", async (reel) => ({ ...(await reel<object>()), getCampaignTableSettingsRaw: async () => ({ recit }) }));
vi.mock("@/src/server/repos/sessions", async (reel) => ({ ...(await reel<object>()), nextEventSeq: async () => 7, insertSessionEvent, listPassagesDuGeste: async () => passages }));
vi.mock("@/src/server/services/sessions", () => ({ getOrOpenSessionForCampaign: async () => "s" }));

const { reformulerLeTour } = await import("./soloReformulation");
const { narrerTourSoloSansFaillir } = await import("./soloNarration");

const ligne = (id: string, seq: number, kind: string, payload: object, actor = "engine") => ({ id, seq, kind, actor, payload, created_at: "2027-01-01T10:00:00Z", session_id: "s" }) as unknown as SessionEventRow;
const scene = (texte: string) => ({ texte, tournures: [], moment: { day: 1, hour: 11, minute: 0 }, meteo: null, nouvelles: [] });
const GESTE = ligne("geste", 1, "player_action", { intent: { text: "J'entre." }, facts: [] }, "player");
const SCENE = ligne("scene", 2, "rule_application", { du_tour: "geste", scene: scene(PLUME) });

const supabase = {} as SupabaseClient<Database>;
const params = { userId: "u", campaignId: "c", sessionId: "s", eventId: "geste" };
let corps: { messages: { role: string; content: string }[]; max_tokens: number }[] = [];
let repondre: () => Response;
const texte = (t: string) => () => new Response(JSON.stringify({ choices: [{ message: { content: t } }], usage: { prompt_tokens: 200, completion_tokens: 40 } }), { status: 200, headers: { "content-type": "application/json" } });

beforeEach(() => {
  corps = [];
  passages = [SCENE];
  recit = { cran: "reformule" };
  fournisseur = new OpenAiCompatibleProvider({ baseUrl: "http://localhost:1234/v1", model: "minuscule" });
  repondre = texte(BON);
  insertSessionEvent.mockClear();
  insertAiUsageLog.mockClear();
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal("fetch", async (_url: string, init: { body: string }) => {
    corps.push(JSON.parse(init.body));
    return repondre();
  });
});

describe("le cran reformulé", () => {
  it("le modèle reçoit le texte de la plume encadré, et sa version va au journal avec ce qu'elle remplace", async () => {
    await reformulerLeTour(supabase, params);
    expect(corps).toHaveLength(1);
    expect(corps[0]!.messages[0]!.content).not.toContain("Mabelle");
    expect(corps[0]!.messages[1]!.content).toContain(`<donnee source="recit-a-recrire">`);
    expect(corps[0]!.messages[1]!.content).toContain(PLUME);
    expect(insertSessionEvent.mock.calls[0]![1]).toMatchObject({ kind: "narration", payload: { from_event: "geste", text: BON, reformule: ["scene"], mesure: { modele: "minuscule", jetons: 40 } } });
    expect(insertAiUsageLog).toHaveBeenCalledTimes(1);
    expect(insertAiUsageLog.mock.calls[0]![1]).toMatchObject({ purpose: "solo_rephrase", outputTokens: 40, campaignId: "c" });
  });

  it.each([
    ["un nom perdu", BON.replace("Mabelle", "une femme")],
    ["un nombre changé", BON.replace("Quatre", "Cinq")],
    ["un nom ajouté", `${BON} Corvin salue.`],
  ])("%s : rien ne s'écrit, l'appel est journalisé", async (_cas, rendu) => {
    repondre = texte(rendu);
    await reformulerLeTour(supabase, params);
    expect(insertSessionEvent).not.toHaveBeenCalled();
    expect(insertAiUsageLog).toHaveBeenCalledTimes(1);
  });

  it("un appel qui échoue est journalisé, et ne jette pas", async () => {
    repondre = () => new Response("panne", { status: 500 });
    await expect(reformulerLeTour(supabase, params)).resolves.toBeUndefined();
    expect(insertSessionEvent).not.toHaveBeenCalled();
    expect(insertAiUsageLog).toHaveBeenCalledTimes(1);
  });

  it("sans modèle, ou sans texte à récrire, aucun appel ne part", async () => {
    fournisseur = null;
    await reformulerLeTour(supabase, params);
    fournisseur = new OpenAiCompatibleProvider({ baseUrl: "http://localhost:1234/v1", model: "minuscule" });
    passages = [ligne("scene", 2, "rule_application", { du_tour: "geste", scene: scene("Rien d'autre.") })];
    await reformulerLeTour(supabase, params);
    passages = [];
    await reformulerLeTour(supabase, params);
    expect(corps).toHaveLength(0);
    expect(insertAiUsageLog).not.toHaveBeenCalled();
  });

  it("le récit n'est jamais « manqué » : la raison dit le cran, modèle joignable ou non", async () => {
    const tour = { worldId: "w", campaignId: "c", playerEntityId: "pj", userId: "u", fromEventId: "geste", playerAction: "J'entre.", facts: [], changes: [], hints: [] };
    expect(await narrerTourSoloSansFaillir(supabase, tour)).toEqual({ ok: false, raison: "reformule" });
    expect(insertSessionEvent).toHaveBeenCalledTimes(1);
    fournisseur = null;
    expect(await narrerTourSoloSansFaillir(supabase, tour)).toEqual({ ok: false, raison: "reformule" });
    recit = { cran: "aucun" };
    corps = [];
    expect(await narrerTourSoloSansFaillir(supabase, tour)).toEqual({ ok: false, raison: "sans_recit" });
    expect(corps).toHaveLength(0);
  });
});

describe("au fil", () => {
  it("la version récrite remplace la scène, mais pas le combat que le moteur raconte ensuite du même geste", async () => {
    const { withTurnSummaries } = await import("@/src/server/services/turnFil");
    const recrit = ligne("recit", 3, "narration", { from_event: "geste", text: BON, reformule: ["scene"] }, "ai");
    const combat = ligne("combat", 4, "rule_application", { source: COMBAT_SOURCE, combat_de: "geste", texte: "Le loup bondit.", tournures: [] });
    const sceneDuFil = (events: SessionEventRow[]) => {
      const item = withTurnSummaries(events, null).find((i) => i.id === "geste");
      return item && "scene" in item ? item.scene : undefined;
    };
    expect(sceneDuFil([GESTE, SCENE])).toBe(PLUME);
    expect(sceneDuFil([GESTE, SCENE, recrit])).toBeUndefined();
    expect(sceneDuFil([GESTE, SCENE, recrit, combat])).toBe("Le loup bondit.");
  });
});
