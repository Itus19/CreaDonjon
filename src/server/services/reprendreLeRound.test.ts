import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ tour: vi.fn(), journal: vi.fn(), ligne: vi.fn(), combat: vi.fn(), inserer: vi.fn(), effets: vi.fn(), retirer: vi.fn(), runtime: vi.fn(), scene: vi.fn(), sac: vi.fn(), savoir: vi.fn(), places: vi.fn(), noter: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/activeEffects", () => ({ deleteFeatureEffectsCreatedSince: m.retirer, deleteParticipantFeatureEffectsCreatedSince: m.retirer, listEffectsCreatedSince: m.effets }));
vi.mock("@/src/server/repos/combats", () => ({ getCombatById: vi.fn(async () => ({ id: "k", round: 3 })), updateCombat: m.combat, updateCombatParticipant: m.ligne }));
vi.mock("@/src/server/repos/npcKnowledge", () => ({ deleteNpcKnowledgeByFacets: m.savoir, deleteNpcKnowledgeBySourceEvents: m.savoir }));
vi.mock("@/src/server/repos/pcDeeds", () => ({ deletePcDeedsBySourceEvents: vi.fn(async () => []) }));
vi.mock("@/src/server/repos/pcTitles", () => ({ deletePcTitlesBySourceEvents: vi.fn(async () => 0) }));
vi.mock("@/src/server/repos/runtimeState", () => ({ putRuntimeState: m.runtime }));
vi.mock("@/src/server/repos/sceneStates", () => ({ putSceneState: m.scene }));
vi.mock("@/src/server/repos/sessions", () => ({ getOpenSessionForCampaign: vi.fn(async () => ({ id: "sess" })), insertSessionEvent: m.inserer, nextEventSeq: vi.fn(async () => 99) }));
vi.mock("@/src/server/services/combats", () => ({ journalCombatEvent: m.noter }));
vi.mock("@/src/server/services/finDuJournal", () => ({ finDuJournal: m.journal, versJournal: (l: unknown) => l }));
vi.mock("@/src/server/services/inventoryActions", () => ({ restoreInventory: m.sac }));
vi.mock("@/src/server/services/runtimeState", () => ({ getEntityRuntimeState: vi.fn(async () => ETAT(3)) }));
vi.mock("@/src/server/services/turnBudgetWrite", () => ({ lireTourDuPj: m.tour }));
vi.mock("@/src/server/services/turnUndo", () => ({ patchDeLaLigne: (b: { hp_current?: number }) => (b.hp_current === undefined ? {} : { hpCurrent: b.hp_current }), remettreLesPlaces: m.places }));

import { emptyScene, type SceneState } from "@/src/core/rules/scene";
import { defaultRuntimeState } from "@/src/core/schemas/runtimeState";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import { leRoundSeReprend, reprendreLeRound } from "@/src/server/services/reprendreLeRound";

const ETAT = (pv: number) => ({ ...defaultRuntimeState(), hp: { ...defaultRuntimeState().hp, current: pv } });
const scene = (jour = 1): SceneState => ({ ...emptyScene("place", { day: jour, hour: 8, minute: 0 }), activeCombatId: "k" });
const USAGE = { reaction_at: null, once: {} };
const db = {} as Parameters<typeof reprendreLeRound>[0];
const ctx = { entityId: "pj", entityName: "Ael", worldId: "w", competences: { catalogue: [] }, sheet: { resources: [] } } as unknown as CharacterActionContext;
const tour = (id: string, seq: number, pv: number, plus: object = {}) => ({ id, seq, kind: "roll", actor: "player", created_at: `2026-12-31T10:00:0${seq}Z`, payload: { undo_before: { runtime: ETAT(pv), scene: scene(), inventory: null, entity_id: "pj", turn_usage: { participant_id: "moi", combat_id: "k", turn_usage: USAGE }, places: { gob: { x: 1, y: 2 } } }, ...plus } });
const coup = (seq: number) => ({ id: `c${seq}`, seq, kind: "combat", actor: "gm", created_at: `2026-12-31T10:00:0${seq}Z`, payload: { combatId: "k", target: "participant", targetId: "gob", before: { id: "gob", hp_current: 7, temp_hp: 0, conditions: [], concentration: null, resources_used: {}, turn_usage: USAGE }, after: { id: "gob", hp_current: 1 } } });

beforeEach(() => {
  vi.resetAllMocks();
  m.effets.mockResolvedValue([]);
  m.savoir.mockResolvedValue(0);
  // Son tour vient de s'ouvrir : rien n'y est encore joué.
  m.tour.mockResolvedValue({ combatId: "k", ligne: { id: "moi", turn_usage: {} }, lignes: [{ id: "moi", label: "Ael", turn_usage: {} }, { id: "gob", label: "Le gobelin", hp_current: 1, turn_usage: { reaction_at: "2:1", once: {} } }], budget: { at: "2:0" }, stamp: "3:0", usage: USAGE, rang: 0 });
});

describe("remonter le temps (V5-41)", () => {
  it("sans tour précédent, ou quand il a ouvert le combat, rien ne se reprend", async () => {
    m.journal.mockResolvedValue([]);
    expect(await leRoundSeReprend(db, { campaignId: "c", entityId: "pj" })).toBeNull();
    m.journal.mockResolvedValue([tour("t1", 1, 9, { combat_opened_id: "k" })]);
    expect(await leRoundSeReprend(db, { campaignId: "c", entityId: "pj" })).toBeNull();
  });
  it("le critère : blessures, places, sac et round reviennent ; chaque changement se relève pour s'annuler", async () => {
    m.journal.mockResolvedValue([tour("t1", 1, 9), coup(2), tour("sort", 3, 3, { rewind: { event_ids: ["t1", "c2"], from_seq: 1 } })]);
    const effet = { id: "e1" };
    m.effets.mockResolvedValue([effet]);
    const r = await reprendreLeRound(db, { ctx, campaignId: "c", callerId: "u", scene: scene(2), eventId: "sort" });
    expect(m.ligne.mock.calls.find((c) => c[1] === "gob")![2]).toEqual({ hpCurrent: 7, turnUsage: USAGE });
    expect(m.noter.mock.calls.some((c) => c[2].targetId === "gob" && c[2].before.hp_current === 1)).toBe(true);
    expect(m.places).toHaveBeenCalledWith(db, "k", { gob: { x: 1, y: 2 } });
    expect(m.combat).toHaveBeenCalledWith(db, "k", { round: 2 });
    expect(m.runtime.mock.calls[0]![1].state.hp.current).toBe(9);
    expect(m.inserer.mock.calls[0]![1].payload.effects_removed).toEqual([effet]);
    expect(m.savoir.mock.calls[0]![1].eventIds).toEqual(["t1", "c2"]);
    // L'heure, elle, ne revient pas.
    expect(r!.scene.time.day).toBe(2);
  });
});
