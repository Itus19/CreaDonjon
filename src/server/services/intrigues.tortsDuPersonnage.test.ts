import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";

/**
 * V4-237 — Le tort du personnage s'écrit avec son haut fait, relevé dans la
 * session du tour : « Annuler ce tour » retire le haut fait (par
 * `source_event_id`) et défait le bloc `wrongs` (par son relevé) ensemble.
 * Les règles sont testées dans `src/core/intrigues/personnage.test.ts`.
 */
const BRAM = "11111111-1111-4111-8111-111111111111";
const ILSE = "22222222-2222-4222-8222-222222222222";
const PJ = "99999999-9999-4999-8999-999999999999";
const base = { wrongs: null as null | { id: string; version: number; display: unknown; data: unknown }, crees: [] as unknown[], maj: [] as unknown[], releves: [] as { sessionId: string; payload: unknown }[] };

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/relations", async (orig) => ({ ...(await orig<object>()), listPartOfRelationsForWorld: async () => [{ source_entity_id: "taverne", target_entity_id: "ville" }] }));
vi.mock("@/src/server/services/sceneGeneration", async (orig) => ({ ...(await orig<object>()), placeChain: (id: string) => (id === "taverne" ? ["taverne", "ville"] : [id]) }));
vi.mock("@/src/server/repos/blocks", async (orig) => ({
  ...(await orig<object>()),
  listBlocksByTypesForEntities: async () => [{ id: "s", entity_id: "ville", block_type: "settlement", data: {} }, ...(base.wrongs ? [{ ...base.wrongs, entity_id: "ville", block_type: "wrongs" }] : [])],
  listBlocksOfTypeForWorld: async () => [],
}));
vi.mock("@/src/server/repos/entities", async (orig) => ({ ...(await orig<object>()), listEntitiesByIds: async () => [{ id: "ville", name: "Hornver" }] }));
vi.mock("@/src/server/repos/npcKnowledge", async (orig) => ({ ...(await orig<object>()), listNpcKnowledge: async () => [{ knowerId: ILSE, source: "observation" }] }));
vi.mock("@/src/server/repos/psyche", async (orig) => ({ ...(await orig<object>()), listAttitudesTowardTarget: async () => [] }));
vi.mock("@/src/server/repos/sessions", async (orig) => ({
  ...(await orig<object>()),
  getSessionEventById: async (_s: unknown, id: string) => (id === "tour-1" ? { id, session_id: "session-1" } : null),
  nextEventSeq: async () => 1,
  insertSessionEvent: async (_s: unknown, p: { sessionId: string; payload: unknown }) => {
    base.releves.push({ sessionId: p.sessionId, payload: p.payload });
    return { id: "ev" };
  },
}));
vi.mock("@/src/server/services/blocks", async (orig) => ({
  ...(await orig<object>()),
  createBlockWithData: async (_s: unknown, p: unknown) => {
    base.crees.push(p);
    return { ok: true };
  },
  updateBlockContent: async (_s: unknown, p: unknown) => {
    base.maj.push(p);
    return { ok: true };
  },
}));

const { consignerLesRuines, consignerLesTortsDuPersonnage } = await import("./intrigues");
const supabase = {} as SupabaseClient<Database>;
const meurtre = { id: "d0", named: false, kind: "meurtre" as const, gravity: "marquant" as const, victimId: BRAM, witnessIds: [ILSE], anonymousWitnesses: 0 };
const p = (faits = [meurtre]) => ({ worldId: "w", campaignId: "c", callerId: "u", sessionEventId: "tour-1", pcEntityId: PJ, placeId: "taverne", hour: 24 * 70, faits });

beforeEach(() => {
  base.wrongs = null;
  base.crees = [];
  base.maj = [];
  base.releves = [];
});

describe("consignerLesTortsDuPersonnage — V4-237", () => {
  it("un meurtre devant un témoin qui le connaît : un tort `death` dont il est l'auteur, connu du témoin, relevé dans la session du tour", async () => {
    expect(await consignerLesTortsDuPersonnage(supabase, p())).toBe(1);
    const cree = base.crees[0] as { blockType: string; data: { live: { kind: string; authorId: string; victimId: string; knownBy: string[]; cause: { kind: string; id: string } }[] } };
    expect(cree.blockType).toBe("wrongs");
    expect(cree.data.live).toMatchObject([{ kind: "death", authorId: PJ, victimId: BRAM, knownBy: [ILSE], cause: { kind: "deed", id: "d0" } }]);
    expect(base.releves).toEqual([{ sessionId: "session-1", payload: { __v: 1, note: "", intrigue_effect: { kind: "block_created", entity_id: "ville", block_type: "wrongs" } } }]);
  });

  it("le bloc existe déjà : son contenu d'avant est relevé (block_before)", async () => {
    base.wrongs = { id: "w1", version: 3, display: {}, data: { __v: 1, live: [], past: [] } };
    await consignerLesTortsDuPersonnage(supabase, p());
    expect(base.maj).toHaveLength(1);
    expect(base.releves[0]?.payload).toEqual({ __v: 1, note: "", intrigue_effect: { kind: "block_before", block_id: "w1", data: { __v: 1, live: [], past: [] } } });
  });

  it("un acte mineur, sans victime, ou hors d'une ville n'écrit rien", async () => {
    expect(await consignerLesTortsDuPersonnage(supabase, p([{ ...meurtre, gravity: "mineur" as never }]))).toBe(0);
    expect(await consignerLesTortsDuPersonnage(supabase, p([{ ...meurtre, victimId: null as never }]))).toBe(0);
    expect(await consignerLesTortsDuPersonnage(supabase, { ...p(), placeId: "ailleurs" })).toBe(0);
    expect(base.crees).toEqual([]);
  });
});

describe("consignerLesRuines — V4-301", () => {
  const ruine = (victimes: string[]) => consignerLesRuines(supabase, { scene: { locationId: "taverne", time: { day: 70, hour: 0, minute: 0 } } as never, worldId: "w", campaignId: "c", callerId: "u", sessionEventId: "tour-1", pcEntityId: PJ, victimes });
  it("le commerce qu'il a fait fermer laisse une ruine, dont la victime sait l'auteur, relevée avec le tour", async () => {
    expect(await ruine([])).toBe(0);
    expect(base.crees).toHaveLength(0);
    expect(await ruine([BRAM])).toBe(1);
    expect(base.crees[0]).toMatchObject({ blockType: "wrongs", visibilityLevel: "gm", data: { live: [{ kind: "ruin", gravity: "notable", victimId: BRAM, authorId: PJ, knownBy: [BRAM] }] } });
    expect(base.releves).toMatchObject([{ sessionId: "session-1", payload: { intrigue_effect: { kind: "block_created", block_type: "wrongs" } } }]);
  });
});
