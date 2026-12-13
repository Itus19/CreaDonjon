import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";

/** V4-168 + V4-173 — la demande de concentration d'un PJ touché à la table ; Chasseur implacable n'en demande pas pour la Marque. */
vi.mock("server-only", () => ({}));
let tenu: { spell_key: string | null; label: string } = { spell_key: "hunters-mark", label: "Marque du chasseur" };
let protegees: string[] = ["hunters-mark"];
const demandees: unknown[] = [];
const rompues: string[] = [];
vi.mock("@/src/server/services/runtimeState", () => ({ getEntityRuntimeState: async () => ({ concentration: tenu }) }));
vi.mock("@/src/server/services/characterActions", () => ({ resolveCharacterActionContext: async () => ({ sheet: { concentrationKept: protegees, concentrationAdvantage: false } }) }));
vi.mock("@/src/server/repos/saveRequests", () => ({
  insertSaveRequest: async (_s: unknown, p: unknown) => {
    demandees.push(p);
  },
}));
vi.mock("@/src/server/services/concentration", () => ({
  breakConcentration: async (_s: unknown, p: { entityId: string }) => {
    rompues.push(p.entityId);
  },
}));
vi.mock("@/src/server/services/engineSigning", () => ({ applySignedEngineChange: async () => undefined }));
vi.mock("@/src/server/repos/blocks", () => ({ listBlocksByTypeForEntities: async () => [] }));
vi.mock("@/src/server/services/combats", () => ({ patchCombatParticipant: async () => undefined }));
vi.mock("@/src/server/services/npcSpellCasting", () => ({ bonusDeFicheAllegee: () => () => 0 }));

const { demandesDeConcentrationDesPj } = await import("./concentrationDesPnj");
const supabase = {} as SupabaseClient<Database>;
const demander = (aTerre = false) =>
  demandesDeConcentrationDesPj(supabase, {
    campaignId: "c",
    combatId: "k",
    callerId: "gm",
    originRollId: null,
    participants: [{ id: "l1", entity_id: "ilyane", label: "Ilyane" }],
    coups: [{ participantId: "l1", degats: 14, aTerre }],
    joueuses: new Map([["ilyane", "u1"]]),
    locale: "fr",
    callerIsGm: true,
  });

beforeEach(() => {
  tenu = { spell_key: "hunters-mark", label: "Marque du chasseur" };
  protegees = ["hunters-mark"];
  demandees.length = 0;
  rompues.length = 0;
});

describe("demandesDeConcentrationDesPj", () => {
  it("Chasseur implacable : touchée en se concentrant sur la Marque, aucune demande, la concentration tient", async () => {
    const faits = await demander();
    expect(demandees).toHaveLength(0);
    expect(faits[0]).toContain("Chasseur implacable");
  });

  it("sur un autre sort, la sauvegarde de Constitution est demandée", async () => {
    tenu = { spell_key: "bless", label: "Bénédiction" };
    await demander();
    expect(demandees).toHaveLength(1);
  });

  it("tombée à 0 PV, la concentration tombe, même sur la Marque", async () => {
    await demander(true);
    expect(rompues).toEqual(["ilyane"]);
  });
});
