import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { emptyScene, type SceneState } from "@/src/core/rules/scene";
import type { SpacePlan } from "@/src/core/worldgen/spacePlan";

/**
 * V3.2-128 — Le détail que la narration montre dans la pièce, confronté au
 * plan. La base est simulée : on vérifie ce qui s'écrit (rien, un refus
 * journalisé, ou une retouche du plan avec sa ligne `ai_proposals`).
 */

vi.mock("server-only", () => ({}));
const glyph = { char: "=", ink: "#a0703c", ground: "#2b1d12" };
const plan: SpacePlan = {
  width: 10,
  depth: 6,
  exits: [{ to: "dehors", side: "south", at: 4, width: 1.5 }],
  furniture: [{ id: "comptoir-1", landmark: "le comptoir", x: 1, y: 0.5, w: 4, d: 1, blocksSight: false, cover: "half", glyph }],
  unplaced: [],
};
let scene: SceneState | null;
let blocPlan: { id: string; version: number; display: unknown; data: unknown; visibility_level: string; visibility_scope_id: string | null } | null;
const propositions: { status: string; payload: unknown; validationErrors?: unknown }[] = [];
const ecritures: unknown[] = [];
const creations: unknown[] = [];

vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => scene }));
vi.mock("@/src/server/repos/blocks", () => ({ listBlocksByTypesForEntities: async () => (blocPlan ? [blocPlan] : []) }));
vi.mock("@/src/server/repos/aiProposals", () => ({
  insertAiProposal: async (_s: unknown, p: { status: string; payload: unknown; validationErrors?: unknown }) => {
    propositions.push(p);
  },
}));
vi.mock("@/src/server/services/blocks", () => ({
  updateBlockContent: async (_s: unknown, p: { data: unknown }) => {
    ecritures.push(p.data);
    return { ok: true };
  },
  createBlockWithData: async (_s: unknown, p: unknown) => {
    creations.push(p);
    return { ok: true };
  },
}));
vi.mock("@/src/server/services/permissions", () => ({ isWorldAdmin: async () => true }));
vi.mock("@/src/server/services/scenePlan", async (importOriginal) => {
  const vrai = await importOriginal<typeof import("@/src/server/services/scenePlan")>();
  return { ...vrai, planDeLaPiece: async () => ({ plan, ignored: [], rooms: [{ id: "cave", name: "La cave", description: "" }], spaceKey: "@lieu", spaces: ["@lieu"], exposure: "indoor", seed: 1, marks: [] }) };
});

const { appliquerDetailDeLaPiece } = await import("./detailsDeLaPiece");
const supabase = {} as SupabaseClient<Database>;
const appel = (detail: { kind: "exit" | "object"; name: string }) =>
  appliquerDetailDeLaPiece(supabase, { worldId: "w", campaignId: "c", sessionEventId: "e", pcId: "pj", callerId: "u", detail, roomsVues: [] });

beforeEach(() => {
  scene = { ...emptyScene("taverne", { day: 1, hour: 12, minute: 0 }), positions: { locationId: "taverne", room: null, at: { pj: { x: 3, y: 3 } } } };
  blocPlan = null;
  propositions.length = 0;
  ecritures.length = 0;
  creations.length = 0;
});

describe("appliquerDetailDeLaPiece (V3.2-128)", () => {
  it("une porte qui existe : rien ne s'écrit", async () => {
    expect(await appel({ kind: "exit", name: "la porte d'entrée" })).toEqual({ ok: true, verdict: "present" });
    expect(propositions).toEqual([]);
  });

  it("une porte vers la cave que le plan n'a pas : refusée et journalisée, rien d'autre", async () => {
    expect(await appel({ kind: "exit", name: "la porte de la cave" })).toEqual({ ok: false, reason: "refused" });
    expect(propositions).toMatchObject([{ status: "rejected", validationErrors: { raison: "sortie_absente" } }]);
    expect(ecritures).toEqual([]);
    expect(creations).toEqual([]);
  });

  it("une bougie : posée dans un bloc « Plans des pièces » neuf, réservé au MJ", async () => {
    expect(await appel({ kind: "object", name: "une bougie" })).toEqual({ ok: true, verdict: "pose" });
    expect(creations).toMatchObject([{ blockType: "space_plan", visibilityLevel: "gm", data: { __v: 1, spaces: { "@lieu": [{ kind: "add", id: "recit-bougie" }] } } }]);
    expect(propositions).toMatchObject([{ status: "applied" }]);
  });

  it("le bloc existe déjà : la retouche s'ajoute aux autres", async () => {
    blocPlan = { id: "b", version: 3, display: {}, data: { __v: 1, spaces: { "@lieu": [{ kind: "remove", id: "x" }] } }, visibility_level: "gm", visibility_scope_id: null };
    await appel({ kind: "object", name: "une bougie" });
    expect(ecritures).toMatchObject([{ spaces: { "@lieu": [{ kind: "remove", id: "x" }, { kind: "add", id: "recit-bougie" }] } }]);
  });
});
