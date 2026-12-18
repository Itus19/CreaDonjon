import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { InventoryBlockData } from "@/src/core/schemas/blocks/inventory";
import type { CharacterActionContext } from "@/src/server/services/characterActions";

/** V4-116 (G1, contenir) — ranger un objet dans le Sac sans fond par la phrase, en solo (le sac simulé). */

vi.mock("server-only", () => ({}));
let data: InventoryBlockData;
const etat: { ecrit: InventoryBlockData | null } = { ecrit: null };
vi.mock("@/src/server/services/sacEcriture", () => ({
  loadInventory: async () => ({ entityId: "pj", id: "b", version: 1, display: {}, data, visibilityLevel: "public", visibilityScopeId: null }),
  writeInventory: async (_s: unknown, _c: unknown, next: InventoryBlockData) => {
    etat.ecrit = next;
    return { block: { id: "b", version: 2, data: next } };
  },
}));

const { rangerDansLeSacSolo } = await import("./sacSansFondSolo");
const supabase = {} as SupabaseClient<Database>;
const ctx = {
  entityId: "pj",
  entityName: "Ysolde",
  ruleNameByKey: { "bag-of-holding": "Sac sans fond", rope: "Corde de chanvre" },
  poidsParCle: { "bag-of-holding": 15, rope: 5 },
  contenances: { sac: 500 },
} as unknown as CharacterActionContext;
const sac = (containers: InventoryBlockData["containers"] = []): InventoryBlockData => ({
  __v: 1,
  items: [
    { id: "sac", qty: 1, ref: { kind: "rule", key: "bag-of-holding" } },
    { id: "corde", qty: 1, ref: { kind: "rule", key: "rope" } },
  ],
  containers,
  currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 },
});

describe("rangerDansLeSacSolo", () => {
  it("range la corde dans le sac sans fond et l'écrit", async () => {
    data = sac();
    const r = await rangerDansLeSacSolo(supabase, { ctx, text: "Je range la corde dans le sac sans fond", callerId: "u" });
    expect(r?.fait).toContain("range Corde de chanvre dans Sac sans fond");
    expect(etat.ecrit?.containers).toEqual([{ id: "sac", label: "Sac sans fond", contains: ["corde"] }]);
  });

  it("sort la corde du sac", async () => {
    data = sac([{ id: "sac", label: "Sac sans fond", contains: ["corde"] }]);
    const r = await rangerDansLeSacSolo(supabase, { ctx, text: "je sors la corde du sac", callerId: "u" });
    expect(r?.fait).toContain("sort Corde de chanvre");
    expect(etat.ecrit?.containers[0]?.contains).toEqual([]);
  });

  it("ne fait rien sans contenant magique ni phrase de rangement", async () => {
    data = sac();
    expect(await rangerDansLeSacSolo(supabase, { ctx: { ...ctx, contenances: {} } as CharacterActionContext, text: "je range la corde dans le sac", callerId: "u" })).toBeNull();
    expect(await rangerDansLeSacSolo(supabase, { ctx, text: "j'ouvre la porte", callerId: "u" })).toBeNull();
  });
});
