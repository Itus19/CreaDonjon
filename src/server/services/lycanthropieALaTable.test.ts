import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { effectToRow } from "@/src/core/rules/durableEffects";
import { effetDeMalediction } from "@/src/core/rules/maledictionDuLycanthrope";
import type { CombatParticipantRow } from "@/src/server/repos/combats";

/**
 * V4-224 — à la table, le PJ maudit par un lycanthrope qui tombe à 0 PV : sa fiche stabilisée, son jeton ôté du plan,
 * et une ligne du lycanthrope de l'autre camp à sa place, à 10 PV et à son rang (la base est simulée).
 */
vi.mock("server-only", () => ({}));
let effets: unknown[] = [];
let mode = "table";
let echecs = 0;
const etats: unknown[] = [];
const ajouts: { entryKey: string; label: string; isAlly: boolean }[] = [];
const ecrits: { id: string; patch: Record<string, unknown> }[] = [];
vi.mock("@/src/server/repos/activeEffects", () => ({ listFeatureEffectsForBearers: async () => effets }));
vi.mock("@/src/server/repos/campaigns", () => ({ getCampaignById: async () => ({ mode }) }));
vi.mock("@/src/server/repos/combats", () => ({
  updateCombatParticipant: async (_s: unknown, id: string, patch: Record<string, unknown>) => {
    ecrits.push({ id, patch });
    return {};
  },
}));
vi.mock("@/src/server/services/combats", () => ({
  addStatblockParticipant: async (_s: unknown, p: { entryKey: string; label: string; isAlly: boolean }) => {
    ajouts.push(p);
    return { id: "p-bete", label: p.label };
  },
}));
vi.mock("@/src/server/services/runtimeState", () => ({
  getEntityRuntimeState: async () => ({ death_saves: { success: 0, fail: echecs } }),
  applyRuntimeStateChange: async (_s: unknown, p: { patch: unknown }) => {
    etats.push(p.patch);
  },
}));
vi.mock("@/src/server/services/sessions", () => ({ getOrOpenSessionForCampaign: async () => "s1" }));

const { lycanthropesALaTable } = await import("./lycanthropieALaTable");
const supabase = {} as SupabaseClient<Database>;
const pj = { id: "p-pj", entity_id: "pj", label: "Ysolde", is_ally: true, initiative: 14, pos_x: 3, pos_y: 4 } as unknown as CombatParticipantRow;
const maudit = () => {
  const e = effetDeMalediction({ devient: "Werebear", nom: "Malédiction du lycanthrope (l'ours-garou)", porteur: "pj", source: "participant:p-ours", round: 1 });
  return { ...effectToRow(e, e.effectId), id: "e1", entity_id: "pj", combat_participant_id: null };
};

beforeEach(() => {
  effets = [];
  mode = "table";
  echecs = 0;
  etats.length = 0;
  ajouts.length = 0;
  ecrits.length = 0;
});

describe("V4-224 — le PJ maudit tombé à 0 PV à la table", () => {
  it("se relève lycanthrope sous la coupe du MJ : fiche stabilisée, ligne du lycanthrope à sa place, 10 PV", async () => {
    effets = [maudit()];
    const faits = await lycanthropesALaTable(supabase, { campaignId: "camp", combatId: "c1", tombes: [pj], callerIsGm: true });
    expect(etats).toEqual([{ death_saves: { success: 3, fail: 0 } }]);
    expect(ajouts).toEqual([expect.objectContaining({ entryKey: "werebear", isAlly: false, label: "Ysolde (lycanthrope)" })]);
    expect(ecrits).toContainEqual({ id: "p-bete", patch: { hpCurrent: 10, initiative: 14, position: { x: 3, y: 4 } } });
    expect(ecrits).toContainEqual({ id: "p-pj", patch: { position: null } });
    expect(faits[0]).toContain("Ysolde ne tombe pas");
  });
  it("sans malédiction, il tombe comme avant", async () => {
    expect(await lycanthropesALaTable(supabase, { campaignId: "camp", combatId: "c1", tombes: [pj], callerIsGm: true })).toEqual([]);
    expect(ajouts).toHaveLength(0);
  });
  it("une joueuse qui le fait tomber : l'indication au MJ, rien d'écrit", async () => {
    effets = [maudit()];
    const faits = await lycanthropesALaTable(supabase, { campaignId: "camp", combatId: "c1", tombes: [pj], callerIsGm: false });
    expect(faits[0]).toContain("au MJ de l'appliquer");
    expect(ajouts).toHaveLength(0);
  });
  it("en solo, le tour des PNJ l'a déjà joué : rien", async () => {
    effets = [maudit()];
    mode = "solo";
    expect(await lycanthropesALaTable(supabase, { campaignId: "camp", combatId: "c1", tombes: [pj], callerIsGm: true })).toEqual([]);
    expect(ajouts).toHaveLength(0);
  });
});
