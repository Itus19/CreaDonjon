import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { defaultRuntimeState } from "@/src/core/schemas/runtimeState";
import { INTRIGUE_TEMPLATES } from "@/src/core/intrigues/gabarits";
import { emptyScene, type SceneState } from "@/src/core/rules/scene";

/** V4-23 — Câblage des gestes : qui est là et voit, le jet du tour, les écritures liées au tour. La lecture de la phrase est testée dans `src/core/psyche/gestesDuTour.test.ts`. */
const BRAM = "11111111-1111-4111-8111-111111111111";
const MIRA = "33333333-3333-4333-8333-333333333333";
const PJ = "99999999-9999-4999-8999-999999999999";
let admin = true;
let etats: { entity_id: string; state: unknown }[] = [];
let lignes: Record<string, unknown>[] = [];
let souvenirs: { summary: string }[] = [];
let avant: string[] = [];
let lectures = 0;
const ressentis: { propositions: { npcId: string; cause: string; weight: string }[]; presentIds: string[]; sessionId: string; sessionEventId: string }[] = [];
let blocsIntrigue: { data: unknown }[] = [];
let lecturesIntrigues = 0;
const servies: { seed: number; sessionId: string }[] = [];
const faits: { scene: Record<string, unknown>; faits: Record<string, unknown>[] }[] = [];

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/services/permissions", () => ({ isWorldAdmin: async () => (lectures++, admin) }));
vi.mock("@/src/server/services/turnContext", () => ({ knownAsByTarget: async () => new Map([[MIRA, "la Rousse"]]) }));
vi.mock("@/src/server/repos/entities", () => ({ listEntitiesByIds: async (_s: unknown, ids: string[]) => ids.map((id) => ({ id, name: id === BRAM ? "Bram" : "Mira" })) }));
vi.mock("@/src/server/repos/runtimeState", () => ({ listRuntimeStatesForCampaign: async () => etats }));
vi.mock("@/src/server/repos/combats", () => ({ listCombatParticipants: async () => lignes }));
vi.mock("@/src/server/repos/psyche", () => ({ listAttitudeEvents: async () => souvenirs }));
vi.mock("@/src/server/repos/sessions", () => ({
  getSessionEventById: async () => ({ session_id: "s" }),
  listRecentEventsByKinds: async () => [{ id: "tour", actor: "player", payload: { intent: { text: "je l'insulte" } } }, ...avant.map((text, i) => ({ id: `t${i}`, actor: "player", payload: { intent: { text } } }))],
}));
vi.mock("@/src/server/services/ressentiDuGeste", () => ({
  appliquerRessentis: async (_s: unknown, p: (typeof ressentis)[number]) => {
    ressentis.push(p);
  },
}));
vi.mock("@/src/server/repos/blocks", () => ({ listBlocksOfTypeForWorld: async () => (lecturesIntrigues++, blocsIntrigue) }));
vi.mock("@/src/server/services/intrigues", () => ({
  aiderIntrigue: async (_s: unknown, p: { seed: number; sessionId: string }) => {
    servies.push({ seed: p.seed, sessionId: p.sessionId });
    return true;
  },
}));
vi.mock("@/src/server/services/hautsFaits", async (original) => ({
  ...(await original<typeof import("@/src/server/services/hautsFaits")>()),
  ecrireHautsFaits: async (_s: unknown, scene: Record<string, unknown>, f: Record<string, unknown>[]) => {
    if (f.length > 0) faits.push({ scene, faits: f });
  },
}));

const { retenirLesGestes } = await import("./gestesDuTour");
const supabase = {} as SupabaseClient<Database>;
const sceneAvec = (ids: string[], plus: Partial<SceneState> = {}): SceneState => ({ ...emptyScene("taverne"), present: [PJ, ...ids].map((entityId) => ({ entityId, zone: "near" as const })), ...plus });
const jouer = (phrase: string, plus: Partial<Parameters<typeof retenirLesGestes>[1]> = {}) =>
  retenirLesGestes(supabase, { worldId: "w", campaignId: "c", sessionEventId: "tour", callerId: "u", pcEntityId: PJ, pcName: "Ash", scene: sceneAvec([BRAM]), phrase, detail: {}, soins: [], ...plus }).then((r) => r.gestes);

beforeEach(() => {
  admin = true;
  [etats, lignes, souvenirs, avant] = [[], [], [], []];
  blocsIntrigue = [];
  lecturesIntrigues = 0;
  servies.length = 0;
  lectures = 0;
  ressentis.length = 0;
  faits.length = 0;
});

describe("retenirLesGestes — V4-23", () => {
  it("rendre une bourse : le souvenir part, lié au tour et à sa séance ; pas de haut fait", async () => {
    expect(await jouer("je lui rends sa bourse")).toBe(1);
    expect(ressentis).toMatchObject([{ sessionId: "s", sessionEventId: "tour", presentIds: [BRAM], propositions: [{ npcId: BRAM, cause: "Tu lui as rendu sa bourse." }] }]);
    expect(faits).toEqual([]);
  });

  it("une phrase sans geste ne lit rien ; sans droit, rien ne s'écrit", async () => {
    expect(await jouer("je regarde autour de moi")).toBe(0);
    expect(lectures).toBe(0);
    admin = false;
    expect(await jouer("je l'insulte")).toBe(0);
    expect(ressentis).toEqual([]);
  });

  it("un absent n'a rien vu, une personne sans connaissance non plus", async () => {
    expect(await jouer("j'insulte Mira")).toBe(0);
    etats = [{ entity_id: BRAM, state: { ...defaultRuntimeState(), conditions: ["unconscious"] } }];
    expect(await jouer("je l'insulte")).toBe(0);
  });

  it("à plusieurs, « l' » reprend la dernière personne nommée, par son surnom aussi", async () => {
    avant = ["je parle à la Rousse"];
    await jouer("je l'insulte", { scene: sceneAvec([BRAM, MIRA]) });
    expect(ressentis[0]!.propositions).toMatchObject([{ npcId: MIRA }]);
  });

  it("un vol raté au jet : la victime perd confiance, et l'acte fait parler", async () => {
    await jouer("je vole la bourse de Bram", { detail: { intent: { kind: "skill_check", action_id: "sleight_of_hand", target_id: `entity:${BRAM}` }, check: { verdict: "fail" } } });
    expect(ressentis[0]!.propositions).toMatchObject([{ npcId: BRAM, weight: "marquant" }]);
    expect(faits[0]!.faits).toMatchObject([{ kind: "vol", victimId: BRAM, victimeTemoin: true }]);
  });

  it("V4-47 : l'acte et le nombre de ses témoins reviennent à l'appelant, pour la loi du lieu", async () => {
    const detail = { intent: { kind: "skill_check", action_id: "sleight_of_hand", target_id: `entity:${BRAM}` }, check: { verdict: "fail" } };
    const r = await retenirLesGestes(supabase, { worldId: "w", campaignId: "c", sessionEventId: "tour", callerId: "u", pcEntityId: PJ, pcName: "Ash", scene: sceneAvec([BRAM, MIRA]), phrase: "je vole la bourse de Bram", detail, soins: [] });
    expect(r.actes).toMatchObject([{ kind: "vol", temoins: 2 }]);
  });

  it("un vol réussi : personne n'a rien vu", async () => {
    expect(await jouer("je vole la bourse de Bram", { detail: { intent: { kind: "skill_check", action_id: "sleight_of_hand", target_id: `entity:${BRAM}` }, check: { verdict: "success" } } })).toBe(0);
  });

  it("rendre deux fois la même bourse ne compte qu'une fois, sauf si le premier tour a été annulé", async () => {
    souvenirs = [{ summary: "Tu lui as rendu sa bourse." }];
    expect(await jouer("je lui rends sa bourse")).toBe(0);
    souvenirs = [{ summary: "Tour annulé : Tu lui as rendu sa bourse." }, { summary: "Tu lui as rendu sa bourse." }];
    expect(await jouer("je lui rends sa bourse")).toBe(1);
  });

  it("en combat, relever quelqu'un à terre se lit sur sa ligne, sans phrase", async () => {
    lignes = [{ id: "l1", entity_id: BRAM, hp_current: 5, conditions: [] }];
    await jouer("", { scene: sceneAvec([BRAM], { activeCombatId: "cb" }), soins: [{ who: "participant:l1", from: 0 }, { who: PJ, from: 2 }] });
    expect(ressentis[0]!.propositions).toMatchObject([{ npcId: BRAM, cause: "Tu lui as sauvé la vie." }]);
    expect(faits[0]!.faits).toMatchObject([{ kind: "sauvetage" }]);
  });

  it("V4-24 : nuire à la cible d'une intrigue touchée la sert ; un geste sans rapport ne lit aucune intrigue", async () => {
    const gabarit = INTRIGUE_TEMPLATES.find((t) => t.roles.some((r) => r.kind === "target" || r.kind === "victim"))!;
    const role = gabarit.roles.find((r) => r.kind === "target" || r.kind === "victim")!;
    blocsIntrigue = [{ data: { __v: 1, templateKey: gabarit.key, siteId: "ville", roles: { [role.key]: BRAM }, seed: 7, status: "active", stage: 0, stageEndsWeek: 3, startedWeek: 1, endedWeek: null, questBlockId: "q" } }];
    await jouer("je lui rends sa bourse");
    expect([lecturesIntrigues, servies]).toEqual([0, []]);
    await jouer("je menace Bram");
    expect(servies).toEqual([{ seed: 7, sessionId: "s" }]);
  });
});
