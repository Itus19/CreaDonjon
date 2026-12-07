import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { SessionEventRow } from "@/src/server/repos/sessions";

/**
 * V3.2-244 — `buildFilApres` : avec `apres`, la lecture part du début du tour qui
 * le contient (jamais du début de la session) ; sans tour avant, tout le fil.
 * Le dépôt est simulé : ce test ne touche pas la base.
 */
const journal: SessionEventRow[] = [];
const lectures: { depuis: number | "tout" }[] = [];

vi.mock("@/src/server/repos/sessions", () => ({
  listSessionEvents: async () => {
    lectures.push({ depuis: "tout" });
    return journal;
  },
  listSessionEventsDepuis: async (_s: unknown, _id: string, depuis: number) => {
    lectures.push({ depuis });
    return journal.filter((e) => e.seq >= depuis);
  },
  debutDeTourJusqua: async (_s: unknown, _id: string, apres: number) => {
    const debuts = journal.filter((e) => e.actor === "player" && (e.kind === "player_action" || e.kind === "roll") && e.seq <= apres);
    return debuts.at(-1)?.seq ?? null;
  },
}));

import { buildFilApres } from "./turnFil";

const row = (o: Partial<SessionEventRow>): SessionEventRow => ({
  id: "e",
  session_id: "s",
  seq: 1,
  kind: "narration",
  actor: "ai",
  actor_user_id: null,
  payload: { text: "x" },
  created_at: "2026-12-07T10:00:00Z",
  ...o,
});
const client = {} as SupabaseClient<never>;

beforeEach(() => {
  lectures.length = 0;
  journal.length = 0;
  journal.push(
    row({ id: "a1", seq: 1, kind: "player_action", actor: "player", payload: { intent: { text: "un" } } }),
    row({ id: "n1", seq: 2 }),
    row({ id: "a2", seq: 3, kind: "player_action", actor: "player", payload: { intent: { text: "deux" } } }),
    row({ id: "n2", seq: 4 }),
    row({ id: "n3", seq: 5 })
  );
});

describe("buildFilApres", () => {
  it("avec `apres`, ne lit que depuis le début du tour qui le contient", async () => {
    const { items, depuis } = await buildFilApres(client, "s", 4);
    expect(depuis).toBe(3);
    expect(lectures).toEqual([{ depuis: 3 }]);
    expect(items.every((i) => i.seq >= 3)).toBe(true);
    expect(items.map((i) => i.id)).toContain("n3");
    expect(items.map((i) => i.id)).not.toContain("a1");
  });

  it("sans tour avant `apres`, rend tout le fil (depuis 0)", async () => {
    journal.length = 0;
    journal.push(row({ id: "w", seq: 1, kind: "world_update", actor: "system", payload: { note: "Scène posée" } }));
    const { items, depuis } = await buildFilApres(client, "s", 1);
    expect(depuis).toBe(0);
    expect(lectures).toEqual([{ depuis: "tout" }]);
    expect(items).toHaveLength(1);
  });

  it("ne rend jamais un élément annulé dans la plage relue", async () => {
    journal.push(row({ id: "u", seq: 6, kind: "system", actor: "system", payload: { __v: 1, undo_turn: { event_ids: ["a2", "n2", "n3"] } } }));
    const { items } = await buildFilApres(client, "s", 5);
    expect(items.map((i) => i.id)).not.toContain("n3");
    expect(items.map((i) => i.id)).not.toContain("a2");
  });
});
