import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";

/** V3.2-64 — Câblage : quelle scène écrite, quelle facette, quelle note. Les règles sont testées dans `observations.test.ts` du noyau. */

const MABELLE = "11111111-1111-4111-8111-111111111111";
const BRAM = "22222222-2222-4222-8222-222222222222";
let admin = true;
let scene: unknown = null;
const scenes: unknown[] = [];
const facettes: { entityId: string; facets: string[]; userId: string | null | undefined; sourceEventId: string | null | undefined }[] = [];
const notes: { entityId: string; text: string }[] = [];

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/services/permissions", () => ({ isWorldAdmin: async () => admin }));
vi.mock("@/src/server/repos/sceneStates", () => ({
  getSceneState: async () => scene,
  putSceneState: async (_s: unknown, p: { state: unknown }) => {
    scenes.push(p.state);
  },
}));
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypesForEntities: async () => [{ entity_id: MABELLE, block_type: "personality", data: { __v: 1, poles: [], speech: { register: "sec", tics: [] } } }],
}));
vi.mock("@/src/server/services/facetDiscoveries", () => ({
  revealFacets: async (_s: unknown, p: { entityId: string; facets: string[]; userId?: string | null; sourceEventId?: string | null }) => {
    facettes.push({ entityId: p.entityId, facets: p.facets, userId: p.userId, sourceEventId: p.sourceEventId });
    return { revealed: p.facets };
  },
}));
vi.mock("@/src/server/services/soloWorldNotes", () => ({
  proposeWorldNote: async (_s: unknown, p: { entityId: string; text: string }) => {
    notes.push({ entityId: p.entityId, text: p.text });
    return { ok: true };
  },
}));

const { appliquerObservations } = await import("./observations");
const supabase = {} as SupabaseClient<Database>;
const base = { worldId: "w", campaignId: "c", sessionId: "s", sessionEventId: "ev", callerId: "u" };

beforeEach(() => {
  admin = true;
  scene = { present: [{ entityId: MABELLE, zone: "near" }], sketches: [] };
  scenes.length = 0;
  facettes.length = 0;
  notes.length = 0;
});

describe("appliquerObservations — V3.2-64", () => {
  it("une émotion vue devient l'humeur du présent", async () => {
    const r = await appliquerObservations(supabase, { ...base, observations: [{ npcId: MABELLE, kind: "emotion", text: "Méfiante." }] });
    expect(r.humeurs).toBe(1);
    expect(scenes).toEqual([{ present: [{ entityId: MABELLE, zone: "near", disposition: "méfiante" }], sketches: [] }]);
  });

  it("une façon de parler que le wiki connaît est découverte, liée au tour ; l'observation ne réécrit rien", async () => {
    await appliquerObservations(supabase, { ...base, observations: [{ npcId: MABELLE, kind: "speech", text: "mielleuse" }] });
    expect(facettes).toEqual([{ entityId: MABELLE, facets: ["speech"], userId: null, sourceEventId: "ev" }]);
    expect(notes).toHaveLength(0);
  });

  it("celle que le wiki n'a pas devient une note du monde ; une esquisse n'en garde rien", async () => {
    await appliquerObservations(supabase, {
      ...base,
      observations: [
        { npcId: BRAM, kind: "speech", text: "jure à chaque phrase" },
        { npcId: "esq-1", kind: "speech", text: "zézaie" },
      ],
    });
    expect(notes).toEqual([{ entityId: BRAM, text: "Façon de parler : jure à chaque phrase" }]);
    expect(facettes).toHaveLength(0);
  });

  it("réservé au MJ du monde", async () => {
    admin = false;
    await appliquerObservations(supabase, { ...base, observations: [{ npcId: MABELLE, kind: "emotion", text: "gaie" }] });
    expect(scenes).toHaveLength(0);
  });
});
