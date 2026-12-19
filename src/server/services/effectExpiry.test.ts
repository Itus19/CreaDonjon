import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { effectToRow, instantiateDurableEffect } from "@/src/core/rules/durableEffects";

/**
 * V4-195 (Hâte) — la fin d'un effet qui a une suite (`after_end`) pose la léthargie sur le même porteur : un effet
 * jusqu'à la fin de son prochain tour, et l'état Neutralisé sur sa ligne. La base est simulée.
 */

vi.mock("server-only", () => ({}));
let rows: unknown[] = [];
const inseres: { bearer: unknown; label: string; payload: unknown }[] = [];
const retires: string[] = [];
const lignesEcrites: { id: string; conditions: unknown }[] = [];
const ligne = { id: "p1", combat_id: "c1", entity_id: "garde", label: "le garde", conditions: [] as string[] };

vi.mock("@/src/server/services/campaigns", () => ({ getCampaign: async () => ({ id: "camp", worldId: "w" }) }));
vi.mock("@/src/server/services/permissions", () => ({ isWorldAdmin: async () => true }));
vi.mock("@/src/server/repos/campaigns", () => ({ listCampaignCharacters: async () => [] }));
vi.mock("@/src/server/repos/combats", () => ({
  getActiveCombatForCampaign: async () => ({ id: "c1" }),
  listCombatParticipants: async () => [ligne],
  updateCombatParticipant: async (_s: unknown, id: string, p: { conditions: unknown }) => {
    lignesEcrites.push({ id, conditions: p.conditions });
    return { ...ligne, conditions: p.conditions };
  },
}));
vi.mock("@/src/server/repos/activeEffects", () => ({
  listFeatureEffectsForBearers: async () => rows,
  deleteFeatureEffect: async (_s: unknown, id: string) => {
    retires.push(id);
  },
  insertFeatureEffect: async (_s: unknown, e: { bearer: unknown; label: string; payload: unknown }) => {
    inseres.push(e);
    return {};
  },
  updateFeatureEffect: async () => undefined,
}));
vi.mock("@/src/server/repos/sessions", () => ({ insertSessionEvent: async () => ({}), nextEventSeq: async () => 1 }));
vi.mock("@/src/server/services/sessions", () => ({ getOrOpenSessionForCampaign: async () => "s1" }));
vi.mock("@/src/server/services/combatForms", () => ({ endFormsAndSummons: async () => undefined }));
vi.mock("@/src/server/services/runtimeState", () => ({ applyRuntimeStateChange: async () => undefined, getEntityRuntimeState: async () => ({ conditions: [] }) }));
vi.mock("@/src/server/services/sacEcriture", () => ({ modifierLeSac: async () => null }));
vi.mock("@/src/server/services/engineSigning", () => ({ applySignedEngineChange: async () => undefined, readCombatEffectsForEngine: async () => [], readCombatParticipantsSigned: async () => [] }));

const { expireFeatureEffects } = await import("./effectExpiry");
const supabase = {} as SupabaseClient<Database>;

const hate = (avecSuite: boolean) =>
  instantiateDurableEffect(
    {
      id: "haste", label: { fr: "Hâte" }, conditions: [], modifiers: [], duration: { unit: "minute", amount: 1 }, concentration: true, ends_on: [], token: null,
      ...(avecSuite ? { after_end: { label: { fr: "Léthargie (Hâte)" }, conditions: ["incapacitated"], restrictions: ["no_movement" as const] } } : {}),
    },
    { bearer: "participant:p1", source: "mage", activationId: "haste", round: 1, currentTurn: "mage" },
  );
const enBase = (avecSuite: boolean) => {
  const row = effectToRow(hate(avecSuite), "haste");
  return { id: "fx1", entity_id: null, combat_participant_id: "p1", label: row.label, source_key: row.source_key, modifiers: row.modifiers, duration: row.duration, payload: row.payload };
};

beforeEach(() => {
  inseres.length = 0;
  retires.length = 0;
  lignesEcrites.length = 0;
});

describe("V4-195 — la suite d'un effet qui prend fin (Hâte)", () => {
  it("concentration rompue : Hâte part, la léthargie arrive avec Neutralisé", async () => {
    rows = [enBase(true)];
    const r = await expireFeatureEffects(supabase, { campaignId: "camp", callerId: "u", events: [{ kind: "concentration_broken", source: "mage" }] });
    expect(r.map((x) => x.label)).toEqual(["Hâte"]);
    expect(retires).toEqual(["fx1"]);
    expect(inseres).toHaveLength(1);
    expect(inseres[0]).toMatchObject({ bearer: { participantId: "p1" }, label: "Léthargie (Hâte)" });
    expect(inseres[0]!.payload).toMatchObject({ restrictions: ["no_movement"], conditions: ["incapacitated"] });
    expect(lignesEcrites).toEqual([{ id: "p1", conditions: ["incapacitated"] }]);
  });

  it("sans suite : rien n'est posé", async () => {
    rows = [enBase(false)];
    await expireFeatureEffects(supabase, { campaignId: "camp", callerId: "u", events: [{ kind: "concentration_broken", source: "mage" }] });
    expect(inseres).toEqual([]);
    expect(lignesEcrites).toEqual([]);
  });
});
