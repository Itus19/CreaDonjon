import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { InventoryBlockData } from "@/src/core/schemas/blocks/inventory";

/** V4-184 — la rouille des Antennes de l'oxydeur sur le sac du personnage. */

let sac: InventoryBlockData;
const ecritures: InventoryBlockData[] = [];
const lignesEcrites: { id: string; patch: Record<string, unknown> }[] = [];

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/services/sacEcriture", () => ({
  loadInventory: async () => ({ entityId: "pj", id: "b1", version: 3, display: {}, data: sac, visibilityLevel: "public", visibilityScopeId: null }),
  writeInventory: async (_s: unknown, _c: unknown, next: InventoryBlockData) => {
    ecritures.push(next);
    return { block: { id: "b1", version: 4, data: next } };
  },
}));
vi.mock("@/src/server/services/referenceChips", () => ({
  resolveRuleNames: async () => new Map([["chain-mail", "Cotte de mailles"], ["longsword", "Épée longue"]]),
}));
vi.mock("@/src/server/services/characterActions", () => ({ resolveCharacterActionContext: async () => ({ sheet: { ac: { value: 15 } } }) }));
vi.mock("@/src/server/repos/combats", () => ({
  updateCombatParticipant: async (_s: unknown, id: string, patch: Record<string, unknown>) => {
    lignesEcrites.push({ id, patch });
  },
}));
/** Un dé qui fait toujours 10. */
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: () => 9 } }));

const { antennesSurLePj, objetsRongeablesDe } = await import("./rouilleSolo");
const supabase = {} as SupabaseClient<Database>;
const base = { entityId: "pj", campaignId: "camp", ligneId: "p-pj", rulesetId: "r1", locale: "fr" as const, callerId: "u", qui: "l'oxydeur", nom: "Antennes", dd: 11 };
const avec = (items: InventoryBlockData["items"]): InventoryBlockData => ({ __v: 1, items, containers: [], currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 } });

beforeEach(() => {
  ecritures.length = 0;
  lignesEcrites.length = 0;
});

describe("V4-184 — la rouille des Antennes", () => {
  it("seulement le métal non magique porté ou tenu : ni le cuir, ni l'arme magique, ni ce qui reste au sac", async () => {
    sac = avec([
      { id: "m", qty: 1, equipped: true, ref: { kind: "rule", key: "chain-mail" } },
      { id: "c", qty: 1, equipped: true, ref: { kind: "rule", key: "leather-armor" } },
      { id: "e", qty: 1, equipped: true, ref: { kind: "rule", key: "longsword" }, magic: { kind: "rule", key: "weapon-1" } },
      { id: "d", qty: 1, ref: { kind: "rule", key: "dagger" } },
    ]);
    expect((await objetsRongeablesDe(supabase, "pj", "r1", "fr"))?.objets).toEqual([{ id: "m", label: "Cotte de mailles", genre: "armure", base: 16, corrosion: 0 }]);
  });
  it("sauvegarde ratée : l'armure rouille (−1), la CA de sa ligne est relue", async () => {
    sac = avec([{ id: "m", qty: 1, equipped: true, ref: { kind: "rule", key: "chain-mail" } }, { id: "e", qty: 1, equipped: true, ref: { kind: "rule", key: "longsword" } }]);
    const r = await antennesSurLePj(supabase, { ...base, saveMod: 0 });
    expect(r).toEqual({ phrase: "l'oxydeur : Antennes sur Cotte de mailles, sauvegarde de Dextérité ratée (10, dé : 10, contre DD 11) : Cotte de mailles rouille (−1 à la CA qu'elle offre). CA 15.", ac: 15 });
    expect(ecritures[0]!.items[0]).toMatchObject({ id: "m", corrosion: 1 });
    expect(lignesEcrites).toEqual([{ id: "p-pj", patch: { ac: 15 } }]);
  });
  it("l'arme qui a frappé, à −4 : la cinquième la détruit, elle quitte le sac", async () => {
    sac = avec([{ id: "m", qty: 1, equipped: true, ref: { kind: "rule", key: "chain-mail" } }, { id: "e", qty: 1, equipped: true, corrosion: 4, ref: { kind: "rule", key: "longsword" } }]);
    const r = await antennesSurLePj(supabase, { ...base, saveMod: 0, prefere: "e" });
    expect(r?.phrase).toBe("l'oxydeur : Antennes sur Épée longue, sauvegarde de Dextérité ratée (10, dé : 10, contre DD 11) : Épée longue tombe en rouille : détruite.");
    expect(ecritures[0]!.items.map((i) => i.id)).toEqual(["m"]);
    expect(lignesEcrites).toEqual([]);
  });
  it("sauvegarde réussie : rien ne rouille ; rien de métal : rien du tout", async () => {
    sac = avec([{ id: "m", qty: 1, equipped: true, ref: { kind: "rule", key: "chain-mail" } }]);
    expect((await antennesSurLePj(supabase, { ...base, saveMod: 1 }))?.phrase).toBe("l'oxydeur : Antennes sur Cotte de mailles, sauvegarde de Dextérité réussie (11, dé : 10, contre DD 11).");
    expect(ecritures).toEqual([]);
    sac = avec([{ id: "c", qty: 1, equipped: true, ref: { kind: "rule", key: "leather-armor" } }]);
    expect(await antennesSurLePj(supabase, { ...base, saveMod: 0 })).toBeNull();
  });
});
