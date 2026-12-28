import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import type { CombatRow } from "@/src/server/repos/combats";

const ecrits: { targetId: string; before: unknown; after: unknown; note: string }[] = [];
let refuse: (targetId: string) => boolean = () => false;

vi.mock("@/src/server/repos/sessions", async (importer) => {
  const vrai = await importer<typeof import("@/src/server/repos/sessions")>();
  return {
    ...vrai,
    nextEventSeq: async () => 7,
    insertSessionEvent: async (_s: unknown, p: { payload: (typeof ecrits)[number] }) => {
      if (refuse(p.payload.targetId)) throw new vrai.EvenementRefuse("row-level security");
      ecrits.push(p.payload);
    },
  };
});
vi.mock("@/src/server/repos/campaigns", async (importer) => ({ ...(await importer<object>()), getClaimedCharacterEntityId: async () => "e-ilse" }));
vi.mock("@/src/server/repos/combats", async (importer) => ({
  ...(await importer<object>()),
  listPlayerCombatViewRows: async () => [
    { id: "l-brann", entity_id: "e-brann" },
    { id: "l-ilse", entity_id: "e-ilse" },
  ],
}));

const { journalCombatEvent } = await import("./combats");
const combat = { id: "c", session_id: "s", campaign_id: "k" } as unknown as CombatRow;
const geste = (targetId: string) => ({ target: "participant" as const, targetId, before: { a: 1 }, after: { a: 2 }, note: "Ilse aide Brann", actorUserId: "u", actor: "player" as const });

describe("V4-166 — le journal d'une joueuse dont le geste touche une autre ligne", () => {
  beforeEach(() => {
    ecrits.length = 0;
    refuse = () => false;
  });

  it("sa propre ligne : écrit tel quel, l'avant et l'après gardés", async () => {
    await journalCombatEvent({} as never, combat, geste("l-ilse"));
    expect(ecrits).toEqual([expect.objectContaining({ targetId: "l-ilse", before: { a: 1 }, after: { a: 2 } })]);
  });

  it("la ligne d'une autre créature, refusée par la base : la phrase va sur la sienne, sans rien à défaire", async () => {
    refuse = (id) => id !== "l-ilse";
    await journalCombatEvent({} as never, combat, geste("l-brann"));
    expect(ecrits).toEqual([expect.objectContaining({ targetId: "l-ilse", before: null, after: null, note: "Ilse aide Brann" })]);
  });

  it("refusée aussi sur sa ligne : l'erreur remonte", async () => {
    refuse = () => true;
    await expect(journalCombatEvent({} as never, combat, geste("l-ilse"))).rejects.toThrow("row-level security");
  });
});
