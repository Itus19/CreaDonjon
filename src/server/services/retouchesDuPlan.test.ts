import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { PlanEdit } from "@/src/core/worldgen/spacePlanEdits";
import type { Database } from "@/src/types/database";

/** V3.2-128 — une retouche du plan : un bloc « Plans des pièces » neuf, réservé au MJ, ou une ligne de plus dans celui qui existe. La base est simulée. */

vi.mock("server-only", () => ({}));
let blocPlan: { id: string; version: number; display: unknown; data: unknown; visibility_level: string; visibility_scope_id: string | null } | null;
const ecritures: unknown[] = [];
const creations: unknown[] = [];

vi.mock("@/src/server/repos/blocks", () => ({ listBlocksByTypesForEntities: async () => (blocPlan ? [blocPlan] : []) }));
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

const { ajouterRetouchesAuPlan } = await import("./retouchesDuPlan");
const bougie: PlanEdit = { kind: "add", id: "recit-bougie", landmark: "une bougie", x: 1, y: 1, w: 0.5, d: 0.5, blocksSight: false, cover: "none" };
const poser = () => ajouterRetouchesAuPlan({} as SupabaseClient<Database>, { locationId: "taverne", spaceKey: "@lieu", edits: [bougie], callerId: "u", changeSource: "user" });

beforeEach(() => {
  blocPlan = null;
  ecritures.length = 0;
  creations.length = 0;
});

describe("ajouterRetouchesAuPlan", () => {
  it("sans bloc : un bloc « Plans des pièces » neuf, réservé au MJ", async () => {
    expect(await poser()).toEqual({ ok: true });
    expect(creations).toMatchObject([{ blockType: "space_plan", visibilityLevel: "gm", data: { __v: 1, spaces: { "@lieu": [{ kind: "add", id: "recit-bougie" }] } } }]);
  });

  it("le bloc existe déjà : la retouche s'ajoute aux autres", async () => {
    blocPlan = { id: "b", version: 3, display: {}, data: { __v: 1, spaces: { "@lieu": [{ kind: "remove", id: "x" }] } }, visibility_level: "gm", visibility_scope_id: null };
    await poser();
    expect(ecritures).toMatchObject([{ spaces: { "@lieu": [{ kind: "remove", id: "x" }, { kind: "add", id: "recit-bougie" }] } }]);
  });
});

describe("V5-13 — le tirage sous lequel un lieu est retouché", () => {
  const dansSonBatiment = () =>
    ajouterRetouchesAuPlan({} as SupabaseClient<Database>, { locationId: "taverne", spaceKey: "@lieu", edits: [bougie], callerId: "u", changeSource: "user", scene: { locationId: "taverne", batiment: { locationId: "taverne", w: 12, d: 9, street: "south" } } });

  it("se note à la première retouche, et ne change plus", async () => {
    await dansSonBatiment();
    expect(creations).toMatchObject([{ data: { tirage: 2 } }]);
    // Un lieu retouché du temps de l'ancien tirage le garde.
    blocPlan = { id: "b", version: 3, display: {}, data: { __v: 1, spaces: { "@lieu": [{ kind: "remove", id: "x" }] } }, visibility_level: "gm", visibility_scope_id: null };
    await dansSonBatiment();
    expect(ecritures[0]).not.toHaveProperty("tirage");
  });
});
