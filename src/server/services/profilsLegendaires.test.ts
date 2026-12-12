import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";

/** V4-115 — les profils légendaires d'un combat, lus en lot (catalogue et wiki). Base simulée. */

vi.mock("server-only", () => ({}));
const LR = { name: "Legendary Resistance (3/Day, or 4/Day in Lair)", description: "If the dragon fails a saving throw, it can choose to succeed instead." };
vi.mock("@/src/server/repos/combats", () => ({
  getCombatById: async () => ({ id: "c", campaign_id: "camp" }),
  listCombatParticipants: async () => [
    { id: "l-dragon", source_kind: "statblock", rule_key: "adult-red-dragon", entity_id: null },
    { id: "l-gob", source_kind: "statblock", rule_key: "goblin", entity_id: null },
    { id: "l-liche", source_kind: "entity", rule_key: null, entity_id: "liche" },
    { id: "l-pj", source_kind: "entity", rule_key: null, entity_id: "pj" },
  ],
}));
vi.mock("@/src/server/services/campaigns", () => ({ getCampaign: async () => ({ id: "camp", worldId: "w" }) }));
const lots: string[][] = [];
vi.mock("@/src/server/services/rules", () => ({
  listRuleEntryBlocksByKeys: async (_s: unknown, _w: string, cles: string[]) => {
    lots.push(cles);
    return {
      "adult-red-dragon": [
        { blockType: "traits", data: { traits: [LR] } },
        { blockType: "legendary_actions", data: { actions: [{ name: "Pounce", description: "…" }, { name: "Fiery Rays", description: "…" }], uses: { count: 3, lair_count: 4 } } },
      ],
      goblin: [{ blockType: "traits", data: { traits: [] } }],
    };
  },
}));
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypeForEntities: async () => [
    {
      entity_id: "liche",
      data: { __v: 1, size: "Medium", creature_type: "undead", ac: { value: 17 }, hp: { value: 315 }, speed: "9 m", abilities: { str: 11, dex: 16, con: 16, int: 21, wis: 14, cha: 16 }, actions: [], reactions: [], traits: [{ name: "Legendary Resistance (4/Day)", text: "…" }], legendary_actions: [{ name: "Deathly Teleport", text: "…" }] },
    },
  ],
}));

const { lireProfilsLegendaires } = await import("./profilsLegendaires");

describe("V4-115 — les profils légendaires d'un combat", () => {
  it("un lot pour le catalogue, un pour le wiki ; rien pour une créature ordinaire ni pour un personnage", async () => {
    const profils = await lireProfilsLegendaires({} as SupabaseClient<Database>, { campaignId: "camp", combatId: "c" });
    expect(profils).toEqual({ "l-dragon": { budget: 3, resistance: 3, antre: { budget: 4, resistance: 4 } }, "l-liche": { budget: 3, resistance: 4 } });
    expect(lots).toEqual([["adult-red-dragon", "goblin"]]);
  });
});
