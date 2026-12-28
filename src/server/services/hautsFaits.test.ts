import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";

/** V3.2-166 — Câblage des hauts faits : témoins, savoir lié au tour, proposition consignée. Les règles sont testées dans `src/core/reputation/hautsFaits.test.ts`. */

const BRAM = "11111111-1111-4111-8111-111111111111";
const ILSE = "22222222-2222-4222-8222-222222222222";
const MIRA = "33333333-3333-4333-8333-333333333333";
const PJ = "99999999-9999-4999-8999-999999999999";
let admin = true;
const hautsFaits: Record<string, unknown>[] = [];
const savoirs: { facts: { knowerId: string; claim: string | null; source: string }[]; sourceEventId: string | null }[] = [];
const propositions: { kind: string; status: string }[] = [];

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/services/permissions", () => ({ isWorldAdmin: async () => admin }));
vi.mock("@/src/server/repos/entities", () => ({ listEntitiesByIds: async () => [{ id: BRAM, name: "Bram" }] }));
vi.mock("@/src/server/repos/relations", () => ({
  listRelationsForEntity: async () => [{ direction: "out", relation_type: "member_of", other: { id: "guilde", entity_kind: "faction" } }],
}));
vi.mock("@/src/server/repos/combats", () => ({
  listCombatParticipants: async () => [
    { id: "a", entity_id: BRAM, label: "Bram", source_kind: "entity" },
    { id: "pj", entity_id: PJ, label: "Toi", source_kind: "entity" },
  ],
}));
vi.mock("@/src/server/repos/pcDeeds", () => ({
  insertPcDeeds: async (_s: unknown, rows: Record<string, unknown>[]) => {
    hautsFaits.push(...rows);
    return rows.map((_, i) => `d${i}`);
  },
}));
vi.mock("@/src/server/repos/npcKnowledge", () => ({
  insertNpcKnowledge: async (_s: unknown, p: (typeof savoirs)[number]) => {
    savoirs.push(p);
  },
}));
vi.mock("@/src/server/repos/aiProposals", () => ({
  insertAiProposal: async (_s: unknown, p: (typeof propositions)[number]) => {
    propositions.push(p);
    return { id: "prop-1" };
  },
}));

// V4-237 : le tort s'écrit avec le haut fait, dans le même tour (testé dans `intrigues.tortsDuPersonnage.test.ts`).
const torts: { sessionEventId: string; faits: { id: string; victimId: string | null }[] }[] = [];
vi.mock("@/src/server/services/intrigues", () => ({
  consignerLesTortsDuPersonnage: async (_s: unknown, p: (typeof torts)[number]) => {
    torts.push(p);
    return 1;
  },
}));

const { proposerHautFait, releverLesCoups } = await import("./hautsFaits");
const supabase = {} as SupabaseClient<Database>;
const scene = { worldId: "w", campaignId: "c", sessionEventId: "tour-1", callerId: "u", pcEntityId: PJ, pcName: "Ash", placeId: "place", hour: 100, presentIds: [BRAM, ILSE, MIRA], anonymousWitnesses: 1 };

beforeEach(() => {
  admin = true;
  hautsFaits.length = 0;
  savoirs.length = 0;
  propositions.length = 0;
  torts.length = 0;
});

describe("releverLesCoups — V3.2-166", () => {
  it("tuer un PNJ devant deux autres : un haut fait avec deux témoins, qui le savent, lié au tour", async () => {
    expect(await releverLesCoups(supabase, scene, { combatId: "cb", agresseurId: PJ, coups: [{ who: "participant:a", from: 4, to: 0 }] })).toMatchObject([{ kind: "meurtre", victimId: BRAM, victimeTemoin: false }]);
    expect(hautsFaits).toMatchObject([{ kind: "meurtre", gravity: "marquant", witnessIds: [ILSE, MIRA], victimEntityId: BRAM, factionEntityId: "guilde", summary: "Ash a tué Bram.", origin: "engine", sourceEventId: "tour-1", occurredHour: 100, anonymousWitnesses: 1 }]);
    expect(savoirs).toEqual([
      {
        campaignId: "c",
        subjectId: PJ,
        facts: [
          { knowerId: ILSE, facet: null, claim: "Ash a tué Bram.", isTrue: true, source: "observation", toldById: null },
          { knowerId: MIRA, facet: null, claim: "Ash a tué Bram.", isTrue: true, source: "observation", toldById: null },
        ],
        sourceEventId: "tour-1",
      },
    ]);
  });

  it("V4-237 : le meurtre écrit aussi son tort, avec l'identifiant du haut fait et l'événement du tour", async () => {
    await releverLesCoups(supabase, scene, { combatId: "cb", agresseurId: PJ, coups: [{ who: "participant:a", from: 4, to: 0 }] });
    expect(torts).toMatchObject([{ sessionEventId: "tour-1", faits: [{ id: "d0", victimId: BRAM }] }]);
  });

  it("sans témoin, le haut fait existe quand même, mais personne ne le sait", async () => {
    await releverLesCoups(supabase, { ...scene, presentIds: [BRAM], anonymousWitnesses: 0 }, { combatId: "cb", agresseurId: PJ, coups: [{ who: "participant:a", from: 4, to: 0 }] });
    expect(hautsFaits).toMatchObject([{ kind: "meurtre", witnessIds: [] }]);
    expect(savoirs[0]?.facts).toEqual([]);
  });

  it("un coup qui ne fait tomber personne ne lit rien et n'écrit rien", async () => {
    expect(await releverLesCoups(supabase, scene, { combatId: "cb", agresseurId: PJ, coups: [{ who: "participant:a", from: 4, to: 2 }] })).toEqual([]);
    expect(hautsFaits).toEqual([]);
  });
});

describe("proposerHautFait — la narration propose (règle 9)", () => {
  it("un vol accepté : consigné, écrit, et la victime qui l'a vu est témoin", async () => {
    expect(await proposerHautFait(supabase, scene, { kind: "vol", gravity: "notable", victimId: BRAM })).toMatchObject({ ok: true, fait: { kind: "vol" } });
    expect(propositions).toMatchObject([{ kind: "set_deed", status: "applied" }]);
    expect(hautsFaits).toMatchObject([{ kind: "vol", origin: "ai", proposalId: "prop-1", witnessIds: [BRAM, ILSE, MIRA] }]);
  });

  it("une victime absente est refusée et consignée, sans haut fait", async () => {
    expect(await proposerHautFait(supabase, scene, { kind: "vol", gravity: null, victimId: "inconnu" })).toEqual({ ok: false, raison: "victime_absente" });
    expect(propositions).toMatchObject([{ status: "rejected" }]);
    expect(hautsFaits).toEqual([]);
  });
});
