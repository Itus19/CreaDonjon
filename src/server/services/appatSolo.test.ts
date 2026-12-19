import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";

vi.mock("server-only", () => ({}));
let de = 10;
const ouvertures: { surpris: boolean; creatures: string[] }[] = [];
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: () => de - 1 } }));
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypeForEntities: async () => [{ entity_id: "mage", data: { __v: 1, size: "Medium", creature_type: "Humanoid", ac: { value: 12 }, hp: { value: 9 }, speed: "9 m", abilities: { str: 9, dex: 14, con: 11, int: 17, wis: 12, cha: 11 }, skills: { Stealth: 4 }, traits: [], actions: [], reactions: [], legendary_actions: [] } }],
}));
vi.mock("@/src/server/repos/entities", () => ({ listEntitiesByIds: async () => [{ id: "mage", name: "La mage" }] }));
vi.mock("@/src/server/services/embuscade", () => ({
  ouvrirLeCombat: async (_s: unknown, p: { surpris: boolean; creatures: string[] }) => {
    ouvertures.push(p);
    return { faits: ["Le combat commence."], combat: true };
  },
}));

const { lAppatSeReferme } = await import("./appatSolo");
const supabase = {} as SupabaseClient<Database>;
const params = { campaignId: "c", callerId: "u", pcEntityId: "pj", locale: "fr" as const, lanceurId: "mage", perceptionPassive: 13 };

describe("V4-198 — l'appât se referme sur le personnage", () => {
  it("sa Discrétion (d20 + 4) au-dessus de la Perception passive : le personnage est surpris", async () => {
    de = 10; // 14 contre 13
    const r = await lAppatSeReferme(supabase, params);
    expect(ouvertures.at(-1)).toMatchObject({ surpris: true, creatures: ["mage"] });
    expect(r.faits[0]).toBe("La mage surgit de sa cachette : la voix était un piège.");
    expect(r.combat).toBe(true);
  });
  it("égale ou en dessous : le personnage la repère, sans surprise", async () => {
    de = 9; // 13 contre 13
    const r = await lAppatSeReferme(supabase, params);
    expect(ouvertures.at(-1)).toMatchObject({ surpris: false });
    expect(r.faits[0]).toBe("Le personnage repère La mage, qui l'attendait à couvert : la voix était un piège.");
  });
});
