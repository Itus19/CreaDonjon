import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { CombatParticipantRow } from "@/src/server/repos/combats";

/**
 * V4-195 (Fou rire) — se relever par sa Réaction (Mot de pouvoir guérisseur) : refusé tant qu'un effet interdit de se
 * relever par ses propres moyens (`no_stand_up`). La base est simulée.
 */

vi.mock("server-only", () => ({}));
let effets: unknown[] = [];
const ecrits: string[] = [];
vi.mock("@/src/server/repos/activeEffects", () => ({ listFeatureEffectsForBearers: async () => effets }));
vi.mock("@/src/server/repos/combats", () => ({
  updateCombatParticipant: async (_s: unknown, id: string) => {
    ecrits.push(id);
    return {};
  },
}));
vi.mock("@/src/server/services/engineSigning", () => ({ applySignedEngineChange: async () => undefined }));

const { trancherLesRelevers } = await import("./releverParReaction");
const supabase = {} as SupabaseClient<Database>;
const ligne = { id: "p-gob", entity_id: null, label: "le gobelin", conditions: ["prone"], turn_usage: { reaction_at: null, once: {} }, initiative: 10, display_order: 0 } as unknown as CombatParticipantRow;
const relever = () =>
  trancherLesRelevers(supabase, {
    campaignId: "camp",
    combat: { round: 1, turn_index: 0, status: "running" },
    lignes: [ligne],
    effets: [{ action: "remove_condition", who: "participant:p-gob", key: "prone", reaction: true }],
    ligneDe: () => ligne,
    callerIsGm: true,
  });
const fouRire = {
  id: "fx",
  entity_id: null,
  combat_participant_id: "p-gob",
  source_key: "hideous-laughter",
  label: "Fou rire",
  modifiers: [],
  duration: { remainingRounds: 10, untilTurnEnd: null, untilRest: false },
  payload: { effectId: "hideous-laughter", activationId: "cast", source: "pj", conditions: ["prone", "incapacitated"], endsOn: [], concentration: true, tokenGrants: null, tokenUsesLeft: 0, startedRound: 1, restrictions: ["no_stand_up"] },
};

beforeEach(() => {
  effets = [];
  ecrits.length = 0;
});

describe("V4-195 — se relever par sa Réaction sous Fou rire", () => {
  it("sans effet qui l'interdit : il se relève et dépense sa Réaction", async () => {
    const r = await relever();
    expect(r.effets).toEqual([{ action: "remove_condition", who: "participant:p-gob", key: "prone" }]);
    expect(ecrits).toEqual(["p-gob"]);
  });

  it("sous Fou rire : il reste à terre, sa Réaction n'est pas dépensée", async () => {
    effets = [fouRire];
    const r = await relever();
    expect(r.effets).toEqual([]);
    expect(ecrits).toEqual([]);
    expect(r.faits[0]).toContain("Fou rire l'empêche de se relever");
  });
});
