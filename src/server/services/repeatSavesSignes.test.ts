import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import { effectToRow, type ActiveDurableEffect } from "@/src/core/rules/durableEffects";

/**
 * V4-195 (Fou rire) — le JS refait aux dégâts qu'une personne qui joue écrit elle-même à la table : effets lus par la
 * voie signée, dé du serveur à l'Avantage, réussite retirée par la voie signée. Lectures, écritures et dé simulés.
 */

const expirations: { events: unknown[]; callerIsGm: boolean }[] = [];
const des: number[] = [];

const fouRire: ActiveDurableEffect = {
  instanceId: "e1",
  effectId: "hideous-laughter",
  activationId: "cast:hideous-laughter",
  label: "Fou rire",
  bearer: "participant:l1",
  source: "pj",
  conditions: ["incapacitated", "prone"],
  modifiers: [],
  concentration: true,
  endsOn: [],
  remainingRounds: 10,
  untilTurnEnd: null,
  untilRest: false,
  tokenGrants: null,
  tokenUsesLeft: 0,
  startedRound: 1,
  repeatSave: { ability: "wis", dc: 14, alsoOnDamage: { advantage: true } },
};

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/services/campaigns", () => ({ getCampaign: async () => ({ id: "camp", worldId: "w" }) }));
vi.mock("@/src/server/services/engineSigning", () => ({
  readCombatEffectsForEngine: async () => [{ id: "e1", entity_id: null, combat_participant_id: "l1", ...effectToRow(fouRire, "hideous-laughter") }],
}));
vi.mock("@/src/server/services/effectExpiry", () => ({
  expireFeatureEffects: async (_s: unknown, p: { events: unknown[]; callerIsGm: boolean }) => {
    expirations.push({ events: p.events, callerIsGm: p.callerIsGm });
  },
}));
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: () => (des.shift() ?? 1) - 1 } }));
vi.mock("@/src/server/services/participantSave", () => ({ targetSaveBonus: async () => ({ bonus: 0, dice: [] }) }));
vi.mock("@/src/server/services/resistanceLegendaire", () => ({ decompterResistancesLegendaires: async () => undefined }));

const { jetsRepetesAuxDegatsSignes } = await import("./repeatSaves");
const supabase = {} as SupabaseClient<Database>;
const gobelin = { id: "l1", entity_id: null, label: "Gobelin", conditions: ["incapacitated", "prone"] } as unknown as CombatParticipantRow;

describe("V4-195 — Fou rire : JS refait aux dégâts écrits par une personne qui joue", () => {
  it("à l'Avantage : 3 puis 17 réussit, l'effet est retiré par la voie signée", async () => {
    expirations.length = 0;
    des.push(3, 17);
    const faits = await jetsRepetesAuxDegatsSignes(supabase, { campaignId: "camp", combatId: "c", lignes: [gobelin], pcEntityIds: new Set(["pj"]), callerId: "u" });
    expect(faits[0]).toContain("réussi");
    expect(expirations).toEqual([{ events: [{ kind: "save_passed", effectInstanceId: "e1" }], callerIsGm: false }]);
  });

  it("raté aux deux dés : rien n'est retiré", async () => {
    expirations.length = 0;
    des.push(3, 5);
    const faits = await jetsRepetesAuxDegatsSignes(supabase, { campaignId: "camp", combatId: "c", lignes: [gobelin], pcEntityIds: new Set(["pj"]), callerId: "u" });
    expect(faits[0]).toContain("raté");
    expect(expirations).toHaveLength(0);
  });
});
