import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";

/** V3.2-83 — La base est simulée : « Annuler ce tour » retire aussi les indices et le savoir des PNJ nés du tour, et remet un signe caché. */

const suppressions: { table: string; eventIds: readonly string[] }[] = [];
const remis: unknown[][] = [];
const journal: { id: string; seq: number; kind: string; actor: string; payload: Record<string, unknown>; created_at: string }[] = [
  { id: "a0", seq: 1, kind: "narration", actor: "ai", payload: {}, created_at: "2026-11-28T08:00:00Z" },
  { id: "a1", seq: 2, kind: "player_action", actor: "player", payload: {}, created_at: "2026-11-28T09:00:00Z" },
  { id: "a2", seq: 3, kind: "rule_application", actor: "system", payload: { source: "pc_concealment", block_id: "b", segment_id: "s", before: null }, created_at: "2026-11-28T09:00:01Z" },
  { id: "a3", seq: 4, kind: "narration", actor: "ai", payload: {}, created_at: "2026-11-28T09:00:02Z" },
  // V3.2-94 : la réponse à une offre de quête, avec le bloc d'avant.
  { id: "a4", seq: 5, kind: "world_update", actor: "player", payload: { quest_change: { block_id: "q1", decision: "accepted" }, quest_before: { block_id: "q1", data: { state: "not_started" } } }, created_at: "2026-11-28T09:00:03Z" },
  // V3.2-119 : un sort qui blesse et paralyse un gobelin, au journal du combat.
  { id: "a5", seq: 6, kind: "combat", actor: "gm", payload: { combatId: "k1", target: "participant", targetId: "g1", before: { id: "g1", hp_current: 7, temp_hp: 0, conditions: [], concentration: null, resources_used: {}, turn_usage: { reaction_at: null, once: {} } }, after: { id: "g1", hp_current: 2, conditions: ["paralyzed"] } }, created_at: "2026-11-28T09:00:04Z" },
];
const lignesRemises: { id: string; patch: unknown }[] = [];
const quetesRemises: unknown[] = [];

vi.mock("server-only", () => ({}));
const partie = { reglages: {} as Record<string, unknown>, echecsDeMort: 0 };
vi.mock("@/src/server/repos/campaigns", () => ({
  getCampaignById: async () => ({ id: "c", mode: "solo", gm_user_id: "u", table_settings: partie.reglages }),
  getClaimedCharacterEntityId: async () => "pj",
}));
vi.mock("@/src/server/services/runtimeState", () => ({ getEntityRuntimeState: async () => ({ death_saves: { success: 0, fail: partie.echecsDeMort } }) }));
vi.mock("@/src/server/repos/sessions", () => ({
  getOpenSessionForCampaign: async () => ({ id: "sess" }),
  debutDesDerniersTours: async () => null,
  listSessionEventsDepuis: async () => journal,
  listSessionEvents: async () => journal,
  nextEventSeq: async () => 5,
  insertSessionEvent: async () => ({ id: "undo" }),
}));
vi.mock("@/src/server/repos/aiProposals", () => ({ listAiProposalsBySessionEventIds: async () => [], updateAiProposalStatus: async () => undefined }));
vi.mock("@/src/server/repos/entities", () => ({ softDeleteEntity: async () => ({ deleted: false }) }));
vi.mock("@/src/server/repos/entityDiscoveries", () => ({ deleteDiscoveriesBySourceEvents: async () => 0 }));
vi.mock("@/src/server/repos/entityFacetDiscoveries", () => ({
  deleteFacetDiscoveriesBySourceEvents: async (_s: unknown, p: { eventIds: readonly string[] }) => {
    suppressions.push({ table: "entity_facet_discoveries", eventIds: p.eventIds });
    return 2;
  },
}));
vi.mock("@/src/server/repos/npcKnowledge", () => ({
  deleteNpcKnowledgeBySourceEvents: async (_s: unknown, p: { eventIds: readonly string[] }) => {
    suppressions.push({ table: "npc_knowledge", eventIds: p.eventIds });
    return 1;
  },
  deleteNpcKnowledgeByFacets: async (_s: unknown, p: { facets: readonly string[] }) => {
    suppressions.push({ table: "npc_knowledge", eventIds: p.facets });
    return p.facets.length;
  },
}));
vi.mock("@/src/server/repos/pcTitles", () => ({ deletePcTitlesBySourceEvents: async () => 0 }));
vi.mock("@/src/server/repos/pcDeeds", () => ({
  deletePcDeedsBySourceEvents: async (_s: unknown, p: { eventIds: readonly string[] }) => {
    suppressions.push({ table: "pc_deeds", eventIds: p.eventIds });
    return ["deed-1"];
  },
}));
vi.mock("@/src/server/repos/activeEffects", () => ({ deleteFeatureEffectsCreatedSince: async () => 0, deleteParticipantFeatureEffectsCreatedSince: async () => 0 }));
vi.mock("@/src/server/repos/runtimeState", () => ({ deleteRuntimeState: async () => undefined, putRuntimeState: async () => undefined }));
vi.mock("@/src/server/repos/sceneStates", () => ({ putSceneState: async () => undefined }));
vi.mock("@/src/server/services/inventoryActions", () => ({ restoreInventory: async () => false }));
vi.mock("@/src/server/services/aiProposals", () => ({ removeAppliedNote: async () => ({ ok: true }) }));
vi.mock("@/src/server/services/combats", () => ({ deleteCombatById: async () => undefined }));
const roundsRemis: unknown[] = [];
vi.mock("@/src/server/repos/combats", () => ({
  updateCombat: async (_s: unknown, id: string, patch: unknown) => void roundsRemis.push({ id, patch }),
  updateCombatParticipant: async (_s: unknown, id: string, patch: unknown) => {
    lignesRemises.push({ id, patch });
    return {};
  },
}));
vi.mock("@/src/server/services/pcConcealment", () => ({
  restorePcConcealments: async (_s: unknown, p: { payloads: unknown[] }) => {
    remis.push(p.payloads);
    return 1;
  },
}));

vi.mock("@/src/server/services/soloQuests", () => ({
  restaurerQuetes: async (_s: unknown, p: { avant: unknown[] }) => {
    quetesRemises.push(...p.avant);
    return p.avant.length;
  },
}));

const { undoLastSoloTurn } = await import("./turnUndo");
const supabase = {} as SupabaseClient<Database>;

beforeEach(() => {
  suppressions.length = 0;
  remis.length = 0;
  partie.reglages = {};
  partie.echecsDeMort = 0;
  quetesRemises.length = 0;
  lignesRemises.length = 0;
});

describe("undoLastSoloTurn — V3.2-83", () => {
  it("les indices révélés et ce que les PNJ ont appris pendant le tour s'en vont ; le signe caché revient", async () => {
    const r = await undoLastSoloTurn(supabase, { campaignId: "c", callerId: "u" });
    expect(r).toMatchObject({ ok: true, reverted: { facets: 2, knowledge: 2, deeds: 1, marks: 1 } });
    expect(suppressions).toEqual([
      { table: "entity_facet_discoveries", eventIds: ["a1", "a2", "a3", "a4", "a5"] },
      { table: "npc_knowledge", eventIds: ["a1", "a2", "a3", "a4", "a5"] },
      // V3.2-166 : les hauts faits du tour aussi.
      { table: "pc_deeds", eventIds: ["a1", "a2", "a3", "a4", "a5"] },
      // V3.2-167 : et la rumeur qu'ils ont fait naître, où qu'on l'ait entendue.
      { table: "npc_knowledge", eventIds: ["rumour:deed-1"] },
    ]);
    expect(remis).toEqual([[journal[2]!.payload]]);
  });

  it("V3.2-94 : une quête acceptée pendant le tour revient pas commencée", async () => {
    const r = await undoLastSoloTurn(supabase, { campaignId: "c", callerId: "u" });
    expect(r).toMatchObject({ ok: true, reverted: { quests: 1 } });
    expect(quetesRemises).toEqual([{ block_id: "q1", data: { state: "not_started" } }]);
  });
});

describe("undoLastSoloTurn — V3.2-119", () => {
  it("la ligne du gobelin blessé et paralysé pendant le tour revient comme avant", async () => {
    const r = await undoLastSoloTurn(supabase, { campaignId: "c", callerId: "u" });
    expect(r).toMatchObject({ ok: true, reverted: { participants: 1 } });
    expect(lignesRemises).toEqual([{ id: "g1", patch: { hpCurrent: 7, tempHp: 0, conditions: [], concentration: null, resourcesUsed: {}, turnUsage: { reaction_at: null, once: {} } } }]);
  });
});

describe("undoLastSoloTurn — V3.2-91, la mort définitive", () => {
  it("mort définitive et personnage mort : le tour fatal ne se défait pas", async () => {
    partie.reglages = { solo_permadeath: true };
    partie.echecsDeMort = 3;
    expect(await undoLastSoloTurn(supabase, { campaignId: "c", callerId: "u" })).toEqual({ ok: false, reason: "permadeath" });
    expect(suppressions).toEqual([]);
  });

  it("mort définitive, personnage vivant : un tour ordinaire s'annule", async () => {
    partie.reglages = { solo_permadeath: true };
    expect(await undoLastSoloTurn(supabase, { campaignId: "c", callerId: "u" })).toMatchObject({ ok: true });
  });

  it("revenir permis (par défaut) : même mort, le tour s'annule", async () => {
    partie.echecsDeMort = 3;
    expect(await undoLastSoloTurn(supabase, { campaignId: "c", callerId: "u" })).toMatchObject({ ok: true });
  });
});

describe("undoLastSoloTurn — V4-64, le tour en plusieurs gestes", () => {
  it("annuler rend tout le tour : les gestes suivants, et le compte du tour du personnage d'avant le premier", async () => {
    const avant = { reaction_at: null, once: {}, budget: { at: "0:0", action: 1, bonus: 1, attacks: 0, extraNotMagic: 0 } };
    const premier = journal[1]!;
    const payloadAvant = premier.payload;
    premier.payload = { undo_before: { entity_id: "pj", runtime: null, scene: null, turn_usage: { participant_id: "l-pj", combat_id: "k1", turn_usage: avant, round: 4 } } };
    journal.push({ id: "a6", seq: 7, kind: "roll", actor: "player", payload: { suite_du_tour: true }, created_at: "2026-11-28T09:00:05Z" });
    try {
      const r = await undoLastSoloTurn(supabase, { campaignId: "c", callerId: "u" });
      expect(r).toMatchObject({ ok: true, undoneEventIds: ["a1", "a2", "a3", "a4", "a5", "a6"] });
      expect(lignesRemises).toContainEqual({ id: "l-pj", patch: { turnUsage: avant } });
      // V5-41 : le round où le tour a commencé revient avec lui.
      expect(roundsRemis).toEqual([{ id: "k1", patch: { round: 4 } }]);
    } finally {
      premier.payload = payloadAvant;
      journal.pop();
    }
  });
});
