import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { PendingRequest } from "@/src/core/schemas/runtimeState";
import type { CharacterActionContext } from "@/src/server/services/characterActions";

/**
 * V4-119 — les bottes Poussée et Ralentissement jouées dans le tour solo. La
 * base est simulée, sans plan : la cible repoussée change de zone ; une
 * créature Très grande ne bouge pas ; Ralentissement pose sa marque.
 */

vi.mock("server-only", () => ({}));

type Ligne = { id: string; combat_id: string; entity_id: string; label: string; is_ally: boolean; hp_current: number; conditions: string[]; pos_x: null; pos_y: null };
let lignes: Ligne[] = [];
let taille = "Medium";

vi.mock("@/src/server/repos/combats", () => ({
  getCombatById: async () => ({ id: "c1", status: "running", round: 2, turn_index: 0 }),
  getCombatParticipantById: async (_s: unknown, id: string) => lignes.find((l) => l.id === id) ?? null,
  listCombatParticipants: async () => lignes,
  updateCombatParticipant: async () => ({}),
}));
vi.mock("@/src/server/repos/sceneStates", () => ({
  getSceneState: async () => ({ activeCombatId: "c1", present: [{ entityId: "garde", zone: "engaged" }] }),
}));
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypeForEntities: async (_s: unknown, ids: string[]) =>
    ids.map((id) => ({
      entity_id: id,
      data: {
        __v: 1, size: taille, creature_type: "Humanoid", ac: { value: 12 }, hp: { value: 11 }, speed: "9 m",
        abilities: { str: 12, dex: 12, con: 12, int: 10, wis: 10, cha: 10 }, traits: [], actions: [], reactions: [], legendary_actions: [],
      },
    })),
}));
vi.mock("@/src/server/services/scenePlan", () => ({ planDeLaPiece: async () => null }));
vi.mock("@/src/server/services/npcSpellCasting", () => ({ bonusDeFicheAllegee: () => () => 0 }));
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: () => 9 } }));

const { bottesALaResolution } = await import("./soloBottes");
const supabase = {} as SupabaseClient<Database>;

const ligne = (id: string, label: string, ally: boolean): Ligne => ({ id: `p-${id}`, combat_id: "c1", entity_id: id, label, is_ally: ally, hp_current: 10, conditions: [], pos_x: null, pos_y: null });
const ctx = (botte: string) =>
  ({
    entityId: "pj",
    sheet: { features: [], abilities: { str: { mod: 3 }, dex: { mod: 1 }, cha: { mod: 0 } }, proficiencyBonus: 2 },
    activeEffects: [],
    inventoryData: { items: [{ id: "arme", ref: { kind: "rule", key: "arme-test" } }] },
    weaponByKey: { "arme-test": { masteryKey: botte, properties: [], isRanged: false, damageType: "bludgeoning" } },
    remainingChoices: [{ id: "fighter.weapon_mastery", kind: "weapon_mastery" }],
    characterData: { choices: { "fighter.weapon_mastery": ["arme-test"] } },
  }) as unknown as CharacterActionContext;
const pending = { action_id: "arme", target_id: "entity:garde", combat_ref: { attacker: "p-pj", target: "p-garde", round: 2 } } as unknown as PendingRequest;
const resoudre = (botte: string, verdict: "hit" | "miss" = "hit") => bottesALaResolution(supabase, { ctx: ctx(botte), campaignId: "camp", pending, verdict });

beforeEach(() => {
  lignes = [ligne("pj", "Ysolde", true), ligne("garde", "le garde", false)];
  taille = "Medium";
});

describe("V4-119 — Poussée et Ralentissement dans le tour solo", () => {
  it("Poussée, touché : la cible recule de 3 m, hors du contact (sans plan, sa zone change)", async () => {
    const r = await resoudre("push");
    expect(r.facts).toEqual(["Poussée : le garde est repoussé de 3 m."]);
    expect(r.zone).toEqual({ entityId: "garde", zone: "near" });
  });

  it("Poussée : une créature Très grande ne bouge pas", async () => {
    taille = "Huge";
    const r = await resoudre("push");
    expect(r.facts).toEqual(["Poussée : le garde est bien trop grand pour reculer."]);
    expect(r.zone).toBeUndefined();
  });

  it("Poussée, raté : rien", async () => {
    const r = await resoudre("push", "miss");
    expect(r.facts).toEqual([]);
    expect(r.zone).toBeUndefined();
  });

  it("Ralentissement, touché : la marque sur la cible", async () => {
    const r = await resoudre("slow");
    expect(r.effects).toEqual([{ action: "apply_condition", who: "participant:p-garde", key: "botte:slow:p-pj:2" }]);
    expect(r.facts[0]).toMatch(/^Ralentissement/);
  });
});
