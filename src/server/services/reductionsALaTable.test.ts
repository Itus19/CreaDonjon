import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";

/** V4-195 (Résistance) — la réduction d'un dé une fois par tour, aussi quand la joueuse répond elle-même à sa sauvegarde. */
vi.mock("server-only", () => ({}));
const LIGNE = "00000000-0000-4000-8000-0000000000aa";
const COMBAT = "00000000-0000-4000-8000-0000000000bb";
let usageSurLaLigne: unknown = { reaction_at: null, once: {} };
const ecritsMj: unknown[] = [];
const ecritsSignes: unknown[] = [];
vi.mock("@/src/server/repos/combats", () => ({
  getCombatById: async () => ({ id: COMBAT, round: 2, turn_index: 1 }),
  getCombatParticipantById: async () => ({ id: LIGNE, combat_id: COMBAT, turn_usage: usageSurLaLigne }),
  updateCombatParticipant: async (_s: unknown, _id: string, patch: unknown) => {
    ecritsMj.push(patch);
  },
}));
vi.mock("@/src/server/services/engineSigning", () => ({
  readCombatParticipantsSigned: async () => [{ id: LIGNE, combat_id: COMBAT, turn_usage: usageSurLaLigne }],
  applySignedEngineChange: async (_s: unknown, p: unknown) => {
    ecritsSignes.push(p);
  },
}));

const { reductionsALaTable } = await import("./reductionsALaTable");
const supabase = {} as SupabaseClient<Database>;
const feu = { type: "fire", count: 1, faces: 4, label: "Résistance (feu)" };
const cible = { id: LIGNE, combat_id: COMBAT, turn_usage: null };

describe("reductionsALaTable", () => {
  beforeEach(() => {
    usageSurLaLigne = { reaction_at: null, once: {} };
    ecritsMj.length = 0;
    ecritsSignes.length = 0;
  });

  it("la joueuse : la réduction joue et l'usage se note par l'écriture signée", async () => {
    const gardees = await reductionsALaTable(supabase, { target: cible, reductions: [feu], typesSubis: ["fire"], joueur: { campaignId: "c1" } });
    expect(gardees).toEqual([feu]);
    expect(ecritsMj).toHaveLength(0);
    expect(ecritsSignes).toHaveLength(1);
    expect(JSON.stringify(ecritsSignes[0])).toContain("damage_reduction:fire");
  });

  it("déjà employée à ce tour : la joueuse ne la relance pas", async () => {
    usageSurLaLigne = { reaction_at: null, once: { "damage_reduction:fire": "2:1" } };
    expect(await reductionsALaTable(supabase, { target: cible, reductions: [feu], typesSubis: ["fire"], joueur: { campaignId: "c1" } })).toEqual([]);
    expect(ecritsSignes).toHaveLength(0);
  });

  it("le MJ écrit la ligne directement", async () => {
    await reductionsALaTable(supabase, { target: cible, reductions: [feu], typesSubis: ["fire"] });
    expect(ecritsMj).toHaveLength(1);
    expect(ecritsSignes).toHaveLength(0);
  });
});
