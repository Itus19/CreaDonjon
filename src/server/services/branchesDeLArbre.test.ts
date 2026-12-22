import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";

/**
 * V4-197 (Branches de l'arbre) — la réaction `pull_near` de la fiche : à portée, sous la Rage ; la sauvegarde de la
 * créature (fiche du wiki d'un PNJ du solo) contre le DD des nombres du barbare, lancée par le serveur.
 */

vi.mock("server-only", () => ({}));
let d20 = 1;
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: () => d20 - 1 } }));
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypeForEntities: async () => [{ data: { __v: 1, size: "Medium", creature_type: "Humanoid", ac: { value: 13 }, hp: { value: 15 }, speed: "9 m", abilities: { str: 14, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }, traits: [], actions: [], reactions: [], legendary_actions: [] } }],
}));
vi.mock("@/src/server/services/participantSave", () => ({ targetSaveBonus: async () => ({ bonus: 0, dice: [], situation: { avantage: "normal", bonus: 0, raisons: [] } }) }));
vi.mock("@/src/server/services/actorNumbers", () => ({ actorNumbersFor: () => ({ "ability.str": 4, proficiency: 3 }) }));

const { brancheDeLaFiche, sauvegardeContreLesBranches } = await import("./branchesDeLArbre");
const supabase = {} as SupabaseClient<Database>;
const branches = {
  id: "branches",
  label: { fr: "Branches" },
  requires: { op: "bears_effect", who: "self", key: "rage" },
  cost: { action: "reaction", resources: [] },
  targets: { kind: "self" },
  effects: [],
  variants: null,
  trigger: { on: "event", event: "turn_started", subject: "any", range: { value: 9, unit: "m" } },
  event_operations: [{ op: "pull_near", save: { ability: "str", dc: { op: "add", args: [{ op: "add", args: [{ op: "num", value: 8 }, { op: "ref", name: "ability.str" }] }, { op: "ref", name: "proficiency" }] } }, within_m: 1.5, speed_zero: true }],
};
const ctx = (rage: boolean) =>
  ({ entityId: "brune", activeEffects: rage ? [{ effectId: "rage", source: "brune" }] : [], sheet: { features: [{ key: "arbre-branches", activation: { activations: [branches] } }] } }) as never as Parameters<typeof brancheDeLaFiche>[0];

describe("Branches de l'arbre, la fiche", () => {
  it("s'offre en Rage, à 9 m, pas plus loin ni sans Rage", () => {
    expect(brancheDeLaFiche(ctx(true), { relation: "enemy", distanceM: 6 })?.regle).toBe("arbre-branches");
    expect(brancheDeLaFiche(ctx(true), { relation: "enemy", distanceM: 12 })).toBeNull();
    expect(brancheDeLaFiche(ctx(false), { relation: "enemy", distanceM: 6 })).toBeNull();
    expect(brancheDeLaFiche(ctx(true), { relation: "enemy", distanceM: null })).not.toBeNull();
  });

  it("la sauvegarde de Force contre 8 + Force + maîtrise (15), avec le bonus de la fiche du PNJ", async () => {
    const branche = brancheDeLaFiche(ctx(true), { relation: "enemy", distanceM: 6 })!;
    const cible = { id: "o", entity_id: "orc", rule_key: null, label: "l'orc" } as never as Parameters<typeof sauvegardeContreLesBranches>[1]["cible"];
    d20 = 3;
    const rate = await sauvegardeContreLesBranches(supabase, { ctx: ctx(true) as never, branche, cible, isPc: false, campaignId: "c", worldId: "w", locale: "fr" });
    expect(rate).toMatchObject({ d20: 3, total: 5, dd: 15, reussi: false });
    expect(rate.phrase({ reacteur: "Brune", deplacee: true })).toContain("téléportée près de Brune");
    d20 = 13;
    expect((await sauvegardeContreLesBranches(supabase, { ctx: ctx(true) as never, branche, cible, isPc: false, campaignId: "c", worldId: "w", locale: "fr" })).reussi).toBe(true);
  });
});
