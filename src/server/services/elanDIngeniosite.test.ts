import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";

/** V4-184 — l'Élan d'ingéniosité du sphinx merveilleux contre les sorts du personnage, en solo. */

type Ligne = Record<string, unknown> & { id: string };
let lignes: Ligne[] = [];
const reactions: string[] = [];
const usages: { id: string; used: Record<string, number> }[] = [];

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/combats", () => ({
  listCombatsForCampaign: async () => [{ id: "c1", status: "running", round: 2, turn_index: 0, campaign_id: "camp" }],
  listCombatParticipants: async () => lignes,
}));
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypeForEntities: async () => [
    {
      entity_id: "sphinx",
      data: {
        __v: 1, size: "Tiny", creature_type: "Celestial", ac: { value: 13 }, hp: { value: 24 }, speed: "6 m, vol 12 m",
        abilities: { str: 6, dex: 17, con: 13, int: 15, wis: 12, cha: 11 }, traits: [], actions: [], legendary_actions: [],
        reactions: [{ name: "Burst of Ingenuity (2/Day)", text: "Trigger: The sphinx or another creature within 30 feet makes an ability check or a saving throw. Response: The sphinx adds 2 to the roll." }],
      },
    },
  ],
}));
const { turnUsageOf } = await import("@/src/core/rules/rollWindow");
vi.mock("@/src/server/services/reactionDuParticipant", () => ({
  peutReagir: (p: { hp_current: number }) => p.hp_current > 0,
  usageDe: (p: { turn_usage?: unknown }) => turnUsageOf(p.turn_usage),
  depenserReaction: async (_s: unknown, p: { id: string }) => {
    reactions.push(p.id);
  },
}));

const { elansPourLesCibles, depenserLesElans } = await import("./elanDIngeniosite");
const supabase = {} as SupabaseClient<Database>;
const ligne = (id: string, entity: string | null, x: number, extra: Partial<Ligne> = {}): Ligne => ({ id, entity_id: entity, label: id, is_ally: false, hp_current: 10, resources_used: {}, turn_usage: null, pos_x: x, pos_y: 0, ...extra });

beforeEach(() => {
  reactions.length = 0;
  usages.length = 0;
  lignes = [ligne("sphinx", "sphinx", 0), ligne("garde", null, 6), ligne("loin", null, 20), ligne("pj", "pj", 3, { is_ally: true })];
});

describe("V4-184 — l'Élan d'ingéniosité", () => {
  it("les créatures de son camp à 9 m, lui compris ; ni le personnage, ni trop loin", async () => {
    const e = await elansPourLesCibles(supabase, { campaignId: "camp", cibles: ["participant:sphinx", "participant:garde", "participant:loin", "participant:pj"] });
    expect([...e!.parCible.keys()]).toEqual(["participant:sphinx", "participant:garde"]);
    expect(e!.parCible.get("participant:garde")).toEqual({ source: "participant:sphinx", bonus: 2, left: 1 });
  });
  it("ses deux usages du jour dépensés : rien", async () => {
    lignes[0] = ligne("sphinx", "sphinx", 0, { resources_used: { "burst-of-ingenuity": 2 } });
    expect(await elansPourLesCibles(supabase, { campaignId: "camp", cibles: ["participant:garde"] })).toBeNull();
  });
  it("soufflé : sa réaction et un usage dépensés, le fait dit", async () => {
    const elans = await elansPourLesCibles(supabase, { campaignId: "camp", cibles: ["participant:garde"] });
    const faits = await depenserLesElans(supabase, {
      elans,
      resolus: [{ action: "saving_throw", who: "participant:garde", ability: "wis", dc: 13, roll: 10, total: 13, passed: true, ingenuity: "participant:sphinx" }],
      ecrire: async (id, used) => {
        usages.push({ id, used });
      },
      callerId: "u",
      labels: new Map([["participant:garde", "le garde"]]),
    });
    expect(reactions).toEqual(["sphinx"]);
    expect(usages).toEqual([{ id: "sphinx", used: { "burst-of-ingenuity": 1 } }]);
    expect(faits).toEqual(["sphinx souffle un Élan d'ingéniosité (réaction) : +2 à la sauvegarde du garde, qui réussit de justesse."]);
  });
});
