import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { CombatParticipantRow } from "@/src/server/repos/combats";

/** V4-115 — le début du tour d'une créature à la table : Régénération, marques de dégâts, budget légendaire. */

vi.mock("server-only", () => ({}));
let traits: { name: string; text: string }[] = [];
let legendaires: { name: string; text: string }[] = [];
let lectures = 0;
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypeForEntities: async () => {
    lectures += 1;
    return [{ entity_id: "troll", data: { __v: 1, size: "Large", creature_type: "Giant", ac: { value: 15 }, hp: { value: 84 }, speed: "9 m", abilities: { str: 18, dex: 13, con: 20, int: 7, wis: 9, cha: 7 }, traits, actions: [], reactions: [], legendary_actions: legendaires } }];
  },
}));
vi.mock("@/src/server/services/rules", () => ({ getRuleEntryForWorld: async () => null }));
const patches: { participantId: string; patch: Record<string, unknown>; note: string }[] = [];
vi.mock("@/src/server/services/combats", () => ({
  patchCombatParticipant: async (_s: unknown, p: { participantId: string; patch: Record<string, unknown>; note: string }) => {
    patches.push(p);
  },
}));

const { debutDeTourDeCreature } = await import("./creaturesLegendaires");
const supabase = {} as SupabaseClient<Database>;
const REGENERATION = {
  name: "Regeneration",
  text: "The troll regains 15 Hit Points at the start of each of its turns. If the troll takes Acid or Fire damage, this trait doesn't function on the troll's next turn. The troll dies only if it starts its turn with 0 Hit Points and doesn't regenerate.",
};
const ligne = (hp: number, conditions: string[] = [], resources_used: Record<string, number> = {}) =>
  ({ id: "l-troll", entity_id: "troll", source_kind: "entity", rule_key: null, label: "Troll", hp_current: hp, hp_max: 84, conditions, resources_used }) as unknown as CombatParticipantRow;
const debut = (row: CombatParticipantRow) => debutDeTourDeCreature(supabase, { row, isPc: false, worldId: "w", actorUserId: "mj", locale: "fr" });

beforeEach(() => {
  traits = [REGENERATION];
  legendaires = [];
  lectures = 0;
  patches.length = 0;
});

describe("V4-115 — début du tour d'une créature à la table", () => {
  it("le troll régénère, sans dépasser son maximum", async () => {
    expect(await debut(ligne(75))).toEqual(["Troll régénère 9 PV (Regeneration)."]);
    expect(patches[0]?.patch).toEqual({ hpCurrent: 84 });
  });

  it("après du feu, il ne régénère pas, et la marque tombe", async () => {
    const faits = await debut(ligne(40, ["prone", "subi:fire"]));
    expect(faits[0]).toContain("ne régénère pas");
    expect(patches[0]?.patch).toEqual({ conditions: ["prone"] });
  });

  it("à 0 PV avec sa marque : il se relève ; avec de l'acide : il meurt", async () => {
    await debut(ligne(0, ["regeneration_a_zero"]));
    expect(patches[0]?.patch).toEqual({ hpCurrent: 15, conditions: [] });
    patches.length = 0;
    const faits = await debut(ligne(0, ["regeneration_a_zero", "subi:acid"]));
    expect(faits[0]).toContain("et meurt");
    expect(patches[0]?.patch).toEqual({ conditions: [] });
  });

  it("V4-248 : ses soins bloqués, il ne régénère pas, et rien n'est écrit", async () => {
    const faits = await debut(ligne(40, ["soins_bloques:l-slaad"]));
    expect(faits).toEqual(["Troll ne régénère pas (Regeneration : ses soins sont bloqués)."]);
    expect(patches).toHaveLength(0);
  });

  it("le budget légendaire revient entier, ses verrous tombent", async () => {
    traits = [];
    legendaires = [{ name: "Pounce", text: "The dragon moves up to half its Speed, and it makes one Rend attack." }];
    await debut(ligne(84, [], { "legendary-actions": 2, "legendary-lock:fiery-rays": 1, "legendary-resistance": 1 }));
    expect(patches[0]?.patch).toEqual({ resourcesUsed: { "legendary-resistance": 1 } });
  });

  it("rien à faire (PV pleins, ni marque ni budget entamé) : aucune lecture, aucune écriture", async () => {
    expect(await debut(ligne(84))).toEqual([]);
    expect(lectures).toBe(0);
    expect(patches).toHaveLength(0);
  });
});
