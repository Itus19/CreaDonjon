import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";

/**
 * V4-65 (esquisse B) — la réponse du personnage à l'attaque d'opportunité
 * offerte : seule la joueuse de la partie répond, le serveur lance la frappe
 * avec l'arme de corps à corps tenue, puis le tour des PNJ reprend.
 */

vi.mock("server-only", () => ({}));

let campagne: { mode: string; gm_user_id: string } | null = { mode: "solo", gm_user_id: "u" };
let pause: Record<string, unknown> | undefined;
let attaque = { total: 15, isCritical: false, isCriticalFail: false, trace: [{ value: 11 }] };
const reprises: unknown[] = [];
const degats: unknown[] = [];
const reactions: string[] = [];
const armesLancees: string[] = [];

vi.mock("@/src/server/repos/campaigns", () => ({
  getCampaignById: async () => campagne,
  listCampaignCharacters: async () => [{ entity_id: "pj", is_pc: true }],
}));
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => ({ activeCombatId: "c1", present: [], ...(pause ? { npcEnPause: pause } : {}) }) }));
vi.mock("@/src/server/repos/combats", () => ({
  getCombatById: async () => ({ id: "c1", status: "running", round: 2, turn_index: 0 }),
  listCombatParticipants: async () => [
    { id: "l-pj", entity_id: "pj", label: "Ysolde", ac: 13, turn_usage: null },
    { id: "l-b", entity_id: "brigand", label: "le brigand", ac: 12, turn_usage: null },
  ],
}));
vi.mock("@/src/server/services/characterActions", () => ({
  resolveCharacterActionContext: async () => ({
    sheet: { abilities: { str: { mod: 2 } }, proficiencyBonus: 2 },
    inventoryData: {
      items: [
        { id: "arc", ref: { kind: "rule", key: "arc-long" }, equipped: true, slot: "two_hands" },
        { id: "epee", ref: { kind: "rule", key: "epee-longue" }, equipped: true, slot: "main_hand" },
      ],
    },
    weaponByKey: { "arc-long": { isRanged: true }, "epee-longue": { isRanged: false } },
  }),
  rollWeaponAttack: async (_s: unknown, p: { itemId: string }) => {
    armesLancees.push(p.itemId);
    return { weaponLabel: "Épée longue", attack: attaque, recorded: true };
  },
  rollWeaponDamage: async () => ({ weaponLabel: "Épée longue", damage: { total: 7 }, recorded: true }),
}));
vi.mock("@/src/server/services/opportunite", () => ({
  depenserReaction: async (_s: unknown, p: { id: string }) => {
    reactions.push(p.id);
  },
}));
vi.mock("@/src/server/services/targetedRoll", () => ({
  applyResolvedEffects: async (_s: unknown, p: { effects: unknown[] }) => {
    degats.push(...p.effects);
    return { changes: [] };
  },
}));
vi.mock("@/src/server/services/soloNpcTurns", () => ({
  jouerTourDesPnj: async (_s: unknown, p: { reprise: unknown }) => {
    reprises.push(p.reprise);
    return ["suite"];
  },
}));
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: () => 9 } }));

const { repondreOpportunite } = await import("./soloOpportunite");
const supabase = {} as SupabaseClient<Database>;
const repondre = (frapper: boolean, callerId = "u") => repondreOpportunite(supabase, { campaignId: "camp", callerId, pnjParticipantId: "l-b", frapper, locale: "fr" });

beforeEach(() => {
  campagne = { mode: "solo", gm_user_id: "u" };
  pause = { combatId: "c1", pnjParticipantId: "l-b", opportunite: true };
  attaque = { total: 15, isCritical: false, isCriticalFail: false, trace: [{ value: 11 }] };
  reprises.length = 0;
  degats.length = 0;
  reactions.length = 0;
  armesLancees.length = 0;
});

describe("V4-65 — répondre à l'attaque d'opportunité", () => {
  it("frapper : l'arme de corps à corps tenue, la réaction dépensée, les dégâts appliqués, puis la reprise", async () => {
    expect(await repondre(true)).toEqual({ ok: true, faits: ["suite"] });
    expect(armesLancees).toEqual(["epee"]);
    expect(reactions).toEqual(["l-pj"]);
    expect(degats).toEqual([{ action: "deal_damage", who: "participant:l-b", amount: 7 }]);
    expect(reprises).toEqual([
      { pnjParticipantId: "l-b", touche: false, bonusCaPj: 0, opportunite: { frappe: true, faits: ["Ysolde frappe le brigand au passage (attaque d'opportunité) avec Épée longue : 15 (dé : 11) contre CA 12 — touché. Dégâts : 7."] } },
    ]);
  });

  it("un coup raté n'inflige rien", async () => {
    attaque = { total: 9, isCritical: false, isCriticalFail: false, trace: [{ value: 5 }] };
    await repondre(true);
    expect(degats).toEqual([]);
  });

  it("le laisser partir : ni jet, ni réaction", async () => {
    await repondre(false);
    expect(armesLancees).toEqual([]);
    expect(reactions).toEqual([]);
    expect(reprises).toEqual([{ pnjParticipantId: "l-b", touche: false, bonusCaPj: 0, opportunite: { frappe: false, faits: ["Ysolde laisse partir le brigand."] } }]);
  });

  it("refus : une autre personne, une table, ou plus rien en attente", async () => {
    expect(await repondre(true, "autre")).toEqual({ ok: false, reason: "forbidden" });
    campagne = { mode: "table", gm_user_id: "u" };
    expect(await repondre(true)).toEqual({ ok: false, reason: "forbidden" });
    campagne = { mode: "solo", gm_user_id: "u" };
    pause = undefined;
    expect(await repondre(true)).toEqual({ ok: false, reason: "plus_en_attente" });
    expect(reprises).toEqual([]);
  });
});
