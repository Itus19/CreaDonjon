import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import { EMPTY_TURN_BUDGET } from "@/src/core/rules/turnBudget";

/**
 * V4-138 — l'attaque du familier en solo (Pacte de la chaîne) : qui paie
 * (une attaque cédée et la Réaction du familier, ou l'action Bonus de
 * l'Engagement), le type investi, et le coup appliqué à la cible.
 */

vi.mock("server-only", () => ({}));

const journal: string[] = [];
const lignes = [
  { id: "l-pj", entity_id: "pj", label: "Vesper", is_ally: true, hp_current: 20, ac: 14, turn_usage: {} },
  { id: "l-fam", entity_id: "fam", label: "Grisaille", is_ally: true, hp_current: 7, ac: 13, turn_usage: {} },
  { id: "l-garde", entity_id: "garde", label: "Garde du pont", is_ally: false, hp_current: 11, ac: 1, turn_usage: {} },
];
let budget = { ...EMPTY_TURN_BUDGET, at: "1:0" };
vi.mock("@/src/server/services/turnBudgetWrite", () => ({
  lireTourDuPj: async () => ({ combatId: "combat", ligne: lignes[0], lignes, usage: {}, budget, stamp: "1:0" }),
  depenserGesteSolo: async (_s: unknown, p: { cout: { kind: string } }) => {
    journal.push(`payer ${p.cout.kind}`);
    return { budget, over: false, neuf: true, lu: {} };
  },
}));
vi.mock("@/src/server/repos/combats", () => ({ getCombatById: async () => ({ id: "combat", round: 1, turn_index: 0, campaign_id: "c" }) }));
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => null }));
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypeForEntities: async () => [
    {
      entity_id: "fam",
      data: {
        __v: 1, size: "Très petite", creature_type: "Dragon", ac: { value: 14 }, hp: { value: 7 }, speed: "4,5 m",
        abilities: { str: 6, dex: 15, con: 13, int: 10, wis: 12, cha: 10 },
        traits: [], reactions: [], legendary_actions: [],
        actions: [{ name: "Morsure", text: "Melee Attack Roll: +4, reach 5 ft. Hit: 4 (1d4 + 2) Piercing damage." }],
      },
    },
  ],
}));
vi.mock("@/src/server/services/reactionDuParticipant", () => ({
  usageDe: () => ({ reaction_at: null, once: {} }),
  depenserReaction: async () => {
    journal.push("réaction du familier");
  },
}));
const appliques: { amount: number; damage_type?: string }[][] = [];
vi.mock("@/src/server/services/targetedRoll", () => ({
  targetDamageDefenses: async () => undefined,
  applyResolvedEffects: async (_s: unknown, p: { effects: { amount: number; damage_type?: string }[] }) => {
    appliques.push(p.effects);
    return { changes: ["Garde du pont : PV 11 → 6."] };
  },
}));

const { familierDuPacteSolo } = await import("./familierDuPacte");
const { zStatblockBlockData } = await import("@/src/core/schemas/blocks/statblock");
const supabase = {} as SupabaseClient<Database>;

const ctx = (aptitudes: string[]) =>
  ({ entityId: "pj", entityName: "Vesper", worldId: "w", sheet: { features: aptitudes.map((key) => ({ key })), attacksPerAction: 1, spellcasting: { saveDc: 15 } } }) as unknown as CharacterActionContext;
const scene = { activeCombatId: "combat", familiers: { pj: { entityId: "fam", forme: "pseudodragon" } } } as never;
const jouer = (aptitudes: string[], text: string) => familierDuPacteSolo(supabase, { ctx: ctx(aptitudes), campaignId: "c", callerId: "u", locale: "fr", text, scene });

beforeEach(() => {
  journal.length = 0;
  appliques.length = 0;
  budget = { ...EMPTY_TURN_BUDGET, at: "1:0" };
});

describe("V4-138 — le familier qui attaque en solo", () => {
  it("la fiche du familier se lit (garde-fou du test)", () => {
    expect(zStatblockBlockData.safeParse({ __v: 1, size: "Très petite", creature_type: "Dragon", ac: { value: 14 }, hp: { value: 7 }, speed: "4,5 m", abilities: { str: 6, dex: 15, con: 13, int: 10, wis: 12, cha: 10 }, traits: [], reactions: [], legendary_actions: [], actions: [{ name: "Morsure", text: "x" }] }).success).toBe(true);
  });

  it("sans le Pacte de la chaîne, la phrase n'est pas jouée ici", async () => {
    expect(await jouer([], "Mon familier attaque le garde")).toBeNull();
  });

  it("avec le pacte : une attaque cédée et la Réaction du familier, le coup sur la cible nommée", async () => {
    const r = await jouer(["pact-of-the-chain"], "Grisaille attaque le garde");
    expect(journal).toEqual(["payer attack", "réaction du familier"]);
    expect(r?.fait).toMatch(/Grisaille attaque Garde du pont avec sa Réaction, à la place d'une attaque de Vesper : Morsure/);
    // CA 1 : la touche est sûre sauf sur un 1 naturel ; le coup est perforant.
    if (/touché/.test(r?.fait ?? "")) expect(appliques[0]![0]!.damage_type).toBe("piercing");
    else expect(appliques).toEqual([]);
  });

  it("avec l'Engagement, par l'action Bonus, et les dégâts radiants", async () => {
    budget = { ...budget, action: 0, attacks: 0 };
    const r = await jouer(["pact-of-the-chain", "eldritch-invocation-investment-of-the-chain-master"], "Grisaille mord le garde, dégâts radiants");
    expect(journal).toEqual(["payer bonus"]);
    expect(r?.fait).toMatch(/action Bonus de son maître/);
    if (/touché/.test(r?.fait ?? "")) expect(appliques[0]![0]!.damage_type).toBe("radiant");
    else expect(appliques).toEqual([]);
  });

  it("sans l'Engagement, plus d'attaque à céder : refusé, rien n'est payé", async () => {
    budget = { ...budget, action: 0, attacks: 0 };
    const r = await jouer(["pact-of-the-chain"], "Grisaille attaque le garde");
    expect(journal).toEqual([]);
    expect(r?.fait).toMatch(/plus d'attaque à céder/);
  });
});
