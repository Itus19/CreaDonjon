import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { applyDelta } from "@/src/core/psyche/apply";

/** V3.2-157 — Câblage du ressenti d'un geste : souvenir lié au tour, proposition consignée, signalement, annulation. Les règles sont testées dans `src/core/psyche/ressentiDuGeste.test.ts`. */

const BRAM = "11111111-1111-4111-8111-111111111111";
const PJ = "99999999-9999-4999-8999-999999999999";
let admin = true;
let axes: Record<string, number> = {};
const souvenirs: { sourceEntityId: string; summary: string; deltas: Record<string, number>; origin: string; sessionEventId: string | null }[] = [];
const propositions: { kind: string; status: string; payload: unknown; sessionEventId?: string | null; targetEntityId?: string | null }[] = [];
const notes: unknown[] = [];

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/services/permissions", () => ({ isWorldAdmin: async () => admin }));
vi.mock("@/src/server/repos/psyche", () => ({
  listAttitudesTowardTarget: async () => [{ source_entity_id: BRAM, axes, shown_axes: null }],
  getAttitude: async () => ({ axes }),
}));
vi.mock("@/src/server/repos/entities", () => ({ listEntitiesByIds: async () => [{ id: BRAM, name: "Bram" }] }));
vi.mock("@/src/server/repos/sessions", () => ({
  nextEventSeq: async () => 7,
  insertSessionEvent: async (_s: unknown, e: { payload: unknown }) => {
    notes.push(e.payload);
  },
}));
vi.mock("@/src/server/repos/aiProposals", () => ({
  insertAiProposal: async (_s: unknown, p: (typeof propositions)[number]) => {
    propositions.push(p);
    return { id: "p" };
  },
}));
vi.mock("@/src/server/services/psyche", () => ({
  addAttitudeEvent: async (_s: unknown, e: (typeof souvenirs)[number]) => {
    souvenirs.push(e);
    for (const [k, d] of Object.entries(e.deltas)) axes[k] = applyDelta(axes[k] ?? 0, d);
    return { ok: true };
  },
}));

const { appliquerRessentis, defaireRessenti, estUnRessenti } = await import("./ressentiDuGeste");
const supabase = {} as SupabaseClient<Database>;
const base = { worldId: "w", campaignId: "c", sessionId: "s", sessionEventId: "tour-1", callerId: "u", pcEntityId: PJ, presentIds: [BRAM] };
const geste = { npcId: BRAM, axis: "trust_distrust" as const, toward: "more" as const, weight: "notable" as const, cause: "Tu lui as rendu sa bourse." };

beforeEach(() => {
  admin = true;
  axes = {};
  souvenirs.length = 0;
  propositions.length = 0;
  notes.length = 0;
});

describe("appliquerRessentis — V3.2-157", () => {
  it("un geste vu écrit un souvenir lié au tour, d'origine player, avec la cause pour résumé ; la proposition est consignée", async () => {
    expect(await appliquerRessentis(supabase, { ...base, propositions: [geste] })).toEqual({ appliques: 1, refuses: 0 });
    expect(souvenirs).toEqual([{ sourceEntityId: BRAM, targetEntityId: PJ, summary: "Tu lui as rendu sa bourse.", deltas: { trust_distrust: 8 }, occurredAtIngame: null, origin: "player", sessionEventId: "tour-1" }]);
    expect(propositions).toMatchObject([{ kind: "set_attitude", status: "applied", sessionEventId: "tour-1", targetEntityId: BRAM, payload: { avant: 0, apres: 8, signale: false } }]);
    expect(notes).toEqual([]);
  });

  it("un revirement de deux crans est signalé dans le fil, en bande nommée", async () => {
    axes = { trust_distrust: -12 };
    await appliquerRessentis(supabase, { ...base, propositions: [{ ...geste, weight: "marquant" }] });
    expect(notes).toMatchObject([{ note: "Bram te regarde autrement : désormais ouvert.", source: "attitude_shift" }]);
  });

  it("un absent est refusé et consigné, sans souvenir", async () => {
    expect(await appliquerRessentis(supabase, { ...base, presentIds: [], propositions: [geste] })).toEqual({ appliques: 0, refuses: 1 });
    expect(souvenirs).toEqual([]);
    expect(propositions).toMatchObject([{ status: "rejected" }]);
  });

  it("réservé au MJ du monde", async () => {
    admin = false;
    expect(await appliquerRessentis(supabase, { ...base, propositions: [geste] })).toEqual({ ok: false, raison: "forbidden" });
  });
});

describe("defaireRessenti — « Annuler ce tour »", () => {
  it("un souvenir compensatoire, lié au même tour, ramène la valeur d'avant", async () => {
    axes = { trust_distrust: -20 };
    await appliquerRessentis(supabase, { ...base, propositions: [geste] });
    const p = propositions[0]!;
    const row = { id: "p", worldId: "w", campaignId: "c", sessionEventId: "tour-1", kind: "set_attitude", targetEntityId: BRAM, payload: p.payload, status: "applied", validationErrors: null, autoApplied: true, reviewedBy: null, appliedAt: null, createdAt: "" } as Parameters<typeof defaireRessenti>[1];
    expect(estUnRessenti(row)).toBe(true);
    expect(await defaireRessenti(supabase, row)).toBe(true);
    expect(axes.trust_distrust).toBe(-20);
    expect(souvenirs[1]).toMatchObject({ origin: "system", sessionEventId: "tour-1", summary: "Tour annulé : Tu lui as rendu sa bourse." });
  });
});
