import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import { effectToRow, type ActiveDurableEffect } from "@/src/core/rules/durableEffects";

/**
 * V4-184 — la sauvegarde refaite à la fin du tour du porteur, quand l'effet s'aggrave à son second échec
 * (Souffle de sommeil, Souffle paralysant). Lectures, écritures et dé simulés.
 */

let lignesDEffets: { id: string; label: string; source_key: string; modifiers: unknown; duration: unknown; payload: unknown }[] = [];
const majEffets: { id: string; patch: { duration?: unknown; payload?: unknown } }[] = [];
const majLignes: { id: string; patch: Record<string, unknown> }[] = [];
const expirations: unknown[] = [];
let de = 5;

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/services/campaigns", () => ({ getCampaign: async () => ({ id: "camp", worldId: "w" }) }));
vi.mock("@/src/server/repos/campaigns", () => ({ listCampaignCharacters: async () => [{ entity_id: "pj", is_pc: true }] }));
vi.mock("@/src/server/repos/activeEffects", () => ({
  listFeatureEffectsForBearers: async () => lignesDEffets,
  updateFeatureEffect: async (_s: unknown, id: string, patch: { duration?: unknown; payload?: unknown }) => {
    majEffets.push({ id, patch });
  },
}));
vi.mock("@/src/server/repos/combats", () => ({
  updateCombatParticipant: async (_s: unknown, id: string, patch: Record<string, unknown>) => {
    majLignes.push({ id, patch });
  },
}));
vi.mock("@/src/server/repos/sessions", () => ({ insertSessionEvent: async () => ({ id: "ev" }), nextEventSeq: async () => 1 }));
vi.mock("@/src/server/services/sessions", () => ({ getOrOpenSessionForCampaign: async () => "s1" }));
vi.mock("@/src/server/services/effectExpiry", () => ({
  expireFeatureEffects: async (_s: unknown, p: { events: unknown[] }) => {
    expirations.push(...p.events);
  },
}));
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: () => de - 1 } }));
vi.mock("@/src/server/services/participantSave", () => ({ targetSaveBonus: async () => ({ bonus: 1, dice: [] }) }));
vi.mock("@/src/server/services/resistanceLegendaire", () => ({ decompterResistancesLegendaires: async () => undefined }));

const { rollRepeatSavesAtTurnEnd } = await import("./repeatSaves");
const supabase = {} as SupabaseClient<Database>;

const sommeil: ActiveDurableEffect = {
  instanceId: "e1",
  effectId: "sleep-breath",
  activationId: "cast:sleep-breath",
  label: "Sleep Breath",
  bearer: "pj",
  source: "participant:d",
  conditions: ["incapacitated"],
  modifiers: [],
  concentration: false,
  endsOn: [],
  remainingRounds: null,
  untilTurnEnd: null,
  untilRest: false,
  tokenGrants: null,
  tokenUsesLeft: 0,
  startedRound: 1,
  repeatSave: { ability: "con", dc: 11, escalate: { conditions: ["unconscious"], repeat: false, rounds: 10, endsOnDamage: true } },
};
const ligne = { id: "lpj", entity_id: "pj", label: "Ysolde", conditions: ["incapacitated", "prone"] } as unknown as CombatParticipantRow;

beforeEach(() => {
  lignesDEffets = [{ id: "e1", ...effectToRow(sommeil, "sleep-breath") }];
  majEffets.length = 0;
  majLignes.length = 0;
  expirations.length = 0;
});

describe("V4-184 — la sauvegarde refaite qui aggrave l'état", () => {
  it("ratée : Neutralisé devient Inconscient, pour 1 minute, sans sauvegarde refaite", async () => {
    de = 5;
    const jets = await rollRepeatSavesAtTurnEnd(supabase, { campaignId: "camp", combatId: "c", ending: ligne, actorUserId: "u" });
    expect(jets[0]?.passed).toBe(false);
    expect(majEffets).toHaveLength(1);
    expect(majEffets[0]!.patch.duration).toEqual({ remainingRounds: 10, untilTurnEnd: null, untilRest: false });
    expect(majEffets[0]!.patch.payload).toMatchObject({ conditions: ["unconscious"], endsOn: [{ event: "damage_taken", subject: "bearer" }] });
    expect((majEffets[0]!.patch.payload as { repeatSave?: unknown }).repeatSave).toBeUndefined();
    expect(majLignes).toEqual([{ id: "lpj", patch: { conditions: ["prone", "unconscious"] } }]);
    expect(expirations).toEqual([]);
  });

  it("réussie : l'effet prend fin, rien ne s'aggrave", async () => {
    de = 15;
    await rollRepeatSavesAtTurnEnd(supabase, { campaignId: "camp", combatId: "c", ending: ligne, actorUserId: "u" });
    expect(majEffets).toEqual([]);
    expect(expirations).toEqual([{ kind: "save_passed", effectInstanceId: "e1" }]);
  });
});
