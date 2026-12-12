import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { CombatParticipantRow, CombatRow } from "@/src/server/repos/combats";

/**
 * V4-128 — une joueuse lance un sort : la RLS lui cache le bloc de stats d'un
 * PNJ du wiki réservé au MJ. Le moteur le lit par la demande signée, et la PNJ
 * qui connaît Contresort est repérée. Base simulée.
 */

// V4-124 : les états du ruleset, sans base : ceux du SRD.
vi.mock("@/src/server/services/definitionsDEtats", async () => {
  const { SRD_CONDITION_EFFECTS } = await import("@/src/core/rules/etats");
  return { definitionsDEtatsDeLaCampagne: async () => SRD_CONDITION_EFFECTS, definitionsDEtatsDuRuleset: async () => SRD_CONDITION_EFFECTS };
});
vi.mock("server-only", () => ({}));

const ligne = (p: Partial<CombatParticipantRow> & { id: string }): CombatParticipantRow =>
  ({
    combat_id: "c", source_kind: "entity", entity_id: null, rule_key: null, label: p.id, initiative: 10, ac: 12, hp_max: 10, hp_current: 10, temp_hp: 0,
    conditions: [], concentration: null, resources_used: {}, turn_usage: { reaction_at: null, once: {} }, is_ally: false, display_order: 0, created_at: "",
    pos_x: null, pos_y: null, hidden_from_players: false, stealth_total: null, form: null, summoned_by: null, controlled_by: null, source_rule_key: null,
    ...p,
  }) as CombatParticipantRow;

const VELRIA = {
  __v: 1, size: "Medium", creature_type: "humanoid", ac: { value: 12 }, hp: { value: 40 }, legendary_actions: [], reactions: [], traits: [],
  abilities: { str: 9, dex: 14, con: 11, int: 17, wis: 12, cha: 11 }, speed: "30 ft.",
  actions: [{ name: "Spellcasting", text: "Velria casts one of the following spells, using Intelligence as the spellcasting ability (spell save DC 14): 1/Day each: Counterspell, Fireball" }],
};
const lignes = [ligne({ id: "pj", entity_id: "kaelis", is_ally: true }), ligne({ id: "velria", entity_id: "velria" })];
const combat = { id: "c", campaign_id: "camp", status: "running", round: 1, turn_index: 0 } as unknown as CombatRow;
const signees: string[] = [];

vi.mock("@/src/server/repos/combats", () => ({ getCombatById: async () => combat, listCombatParticipants: async () => lignes, updateCombatParticipant: async () => ({}) }));
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => null }));
// La RLS de la joueuse : le bloc réservé au MJ ne lui revient pas.
vi.mock("@/src/server/repos/blocks", () => ({ listBlocksByTypeForEntities: async () => [] }));
vi.mock("@/src/server/services/engineSigning", () => ({
  readCombatStatblocksForEngine: async (_s: unknown, p: { combatId: string }) => {
    signees.push(p.combatId);
    return [{ entity_id: "velria", data: VELRIA }];
  },
}));
vi.mock("@/src/server/services/combats", () => ({ getParticipantCharacteristics: async () => ({ kind: "none" }), journalCombatEvent: async () => undefined }));
vi.mock("@/src/server/services/rules", () => ({ resolveEntryBlocksInRuleset: async () => null }));

const { contreursPossibles } = await import("./contresortPnj");
const supabase = {} as SupabaseClient<Database>;
const demande = { campaignId: "camp", combatId: "c", casterEntityId: "kaelis", niveauDuSort: 3, composantes: ["V", "S"], lignes };

describe("V4-128 — la fiche cachée d'un PNJ lue pour le moteur", () => {
  it("lue par la demande signée pour une joueuse : la PNJ qui connaît Contresort est repérée", async () => {
    const lu = await contreursPossibles(supabase, { ...demande, lectureSignee: true });
    expect(lu?.contreurs.map((c) => c.ligne.id)).toEqual(["velria"]);
    expect(signees).toEqual(["c"]);
  });
  it("sans elle, la RLS la cache : personne ne contre (la limite d'avant)", async () => {
    const lu = await contreursPossibles(supabase, { ...demande, lectureSignee: false });
    expect(lu?.contreurs).toEqual([]);
  });
});
