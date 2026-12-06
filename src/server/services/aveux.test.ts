import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";

/** V3.2-154 — Câblage de l'aveu : la facette liée au tour, la proposition consignée, le refus journalisé. Les règles sont testées dans `src/core/psyche/aveux.test.ts`. */

const MABELLE = "11111111-1111-4111-8111-111111111111";
let admin = true;
let connues = new Set<string>();
const facettes: { entityId: string; facets: string[]; sourceEventId: string | null | undefined }[] = [];
const propositions: { kind: string; status: string; payload: unknown; validationErrors?: unknown; sessionEventId?: string | null }[] = [];

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/services/permissions", () => ({ isWorldAdmin: async () => admin }));
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypesForEntities: async () => [
    {
      entity_id: MABELLE,
      block_type: "personality",
      data: {
        __v: 1,
        poles: [],
        aspirations: [{ id: "asp-1", text: "Venger son frère", horizon: "life", intensity: 3, visibility: { level: "gm", scopeId: null } }],
        limits: ["Ne lève pas la main sur un enfant"],
      },
    },
  ],
}));
vi.mock("@/src/server/repos/entityFacetDiscoveries", () => ({ listFacetDiscoveries: async () => new Map([[MABELLE, connues]]) }));
vi.mock("@/src/server/repos/aiProposals", () => ({
  insertAiProposal: async (_s: unknown, p: (typeof propositions)[number]) => {
    propositions.push(p);
    return { id: "p" };
  },
}));
vi.mock("@/src/server/services/facetDiscoveries", () => ({
  revealFacets: async (_s: unknown, p: { entityId: string; facets: string[]; sourceEventId?: string | null }) => {
    facettes.push({ entityId: p.entityId, facets: p.facets, sourceEventId: p.sourceEventId });
    return { revealed: p.facets };
  },
}));

const { appliquerAveu } = await import("./aveux");
const supabase = {} as SupabaseClient<Database>;
const base = { worldId: "w", campaignId: "c", sessionEventId: "tour-1", callerId: "u", npcId: MABELLE, presentIds: [MABELLE] };

beforeEach(() => {
  admin = true;
  connues = new Set();
  facettes.length = 0;
  propositions.length = 0;
});

describe("appliquerAveu — V3.2-154", () => {
  it("un repère de sa fiche : l'aspiration est découverte, liée au tour, et la proposition consignée appliquée", async () => {
    expect(await appliquerAveu(supabase, { ...base, repere: "aspiration:asp-1" })).toEqual({ ok: true, facette: "aspiration:asp-1" });
    expect(facettes).toEqual([{ entityId: MABELLE, facets: ["aspiration:asp-1"], sourceEventId: "tour-1" }]);
    expect(propositions).toMatchObject([{ kind: "set_discovery", status: "applied", sessionEventId: "tour-1" }]);
  });

  it("un repère inconnu : refusé, consigné avec sa raison et journalisé ; rien n'est découvert", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    expect(await appliquerAveu(supabase, { ...base, repere: "aspiration:asp-9" })).toEqual({ ok: false, raison: "repere_inconnu" });
    expect(facettes).toEqual([]);
    expect(propositions).toMatchObject([{ kind: "set_discovery", status: "rejected", validationErrors: { raison: "repere_inconnu" } }]);
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
  });

  it("un absent de la scène, ou un lecteur qui n'est pas MJ du monde : rien", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    expect(await appliquerAveu(supabase, { ...base, presentIds: [], repere: "limit:0" })).toEqual({ ok: false, raison: "absent" });
    admin = false;
    expect(await appliquerAveu(supabase, { ...base, repere: "limit:0" })).toEqual({ ok: false, raison: "forbidden" });
    expect(facettes).toEqual([]);
  });
});
