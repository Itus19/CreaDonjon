import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { emptyScene, type SceneState } from "@/src/core/rules/scene";

/** V4-196 — la mimique touchée en solo : une page, le combat, le personnage Agrippé par elle. La base est simulée. */

vi.mock("server-only", () => ({}));
let scene: SceneState = emptyScene("geole");
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => scene, putSceneState: async (_s: unknown, p: { state: SceneState }) => { scene = p.state; } }));
vi.mock("@/src/server/services/permissions", () => ({ isWorldAdmin: async () => true }));
vi.mock("@/src/server/services/embuscade", () => ({
  ficheDuSrd: async (_s: unknown, _w: string, cle: string) => (cle === "mimic" ? { name: "Mimic" } : null),
  ouvrirLeCombat: async (_s: unknown, p: { creatures: string[]; pcEntityId: string }) => ({ faits: ["Le combat commence : Mimique contre le personnage."], combat: true, combatId: "k", round: 1, lignes: { [p.pcEntityId]: "l-pj", [p.creatures[0]!]: "l-mim" } }),
}));
vi.mock("@/src/server/services/entities", () => ({ createImportedEntities: async () => [{ id: "mim" }] }));
vi.mock("@/src/server/repos/worldExport", () => ({ insertImportedBlocks: async () => undefined }));
vi.mock("@/src/server/services/discoveries", () => ({ discoverEntity: async () => undefined }));
vi.mock("@/src/server/repos/combats", () => ({
  getActiveCombatForCampaign: async () => null,
  getCombatParticipantById: async () => ({ id: "l-pj", conditions: [] }),
  listCombatParticipants: async () => [],
  updateCombatParticipant: async () => undefined,
}));
const patchs: unknown[] = [];
vi.mock("@/src/server/services/combats", () => ({ addEntityParticipant: async () => null, initiativeForParticipant: async () => ({ mod: 0, advantage: "none" }), patchCombatParticipant: async (_s: unknown, p: unknown) => { patchs.push(p); return null; } }));
const sources: unknown[] = [];
vi.mock("@/src/server/services/etatsPosesAvecSource", () => ({ poserEtatAvecSource: async (_s: unknown, p: unknown) => { sources.push(p); } }));

const { laMimiqueSeRevele } = await import("./mimiqueSolo");

describe("V4-196 — la mimique se révèle, en solo", () => {
  it("prend corps, ouvre le combat et tient le personnage Agrippé avec elle pour source", async () => {
    const r = await laMimiqueSeRevele({} as SupabaseClient<Database>, { worldId: "w", campaignId: "c", callerId: "u", pcEntityId: "pj", locale: "fr", apparence: "un coffre" });
    expect(r.combat).toBe(true);
    expect(scene.present.some((x) => x.entityId === "mim")).toBe(true);
    expect(patchs).toEqual([expect.objectContaining({ participantId: "l-pj", patch: { conditions: ["grappled"] } })]);
    expect(sources).toEqual([expect.objectContaining({ ligneId: "l-pj", etat: "grappled", source: { id: "l-mim", label: "Mimique" }, round: 1 })]);
  });
});
