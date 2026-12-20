import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { PendingRoll } from "@/src/core/rules/rollWindow";

vi.mock("server-only", () => ({}));
const ouvertes: { choices: unknown[]; state: { choices: unknown[] } }[] = [];
vi.mock("@/src/server/services/engineSigning", () => ({
  openRollWindow: async (_s: unknown, p: { window: { choices: unknown[]; state: { choices: unknown[] } } }) => {
    ouvertes.push(p.window);
    return "fenetre-1";
  },
  applySignedEngineChange: async () => ({ ok: true }),
  readCombatParticipantsSigned: async () => [],
}));

const { interveneOnRoll, lignesDeDetour, DETOURNER_L_ATTAQUE } = await import("./rollWindows");
const supabase = {} as SupabaseClient<Database>;
const PNJ = "11111111-1111-4111-8111-111111111111";
const G1 = "22222222-2222-4222-8222-222222222222";
const G2 = "33333333-3333-4333-8333-333333333333";
const CAMP = "44444444-4444-4444-8444-444444444444";

const jet = (total: number): PendingRoll => ({ kind: "attack", roller: "pj", target: `participant:${PNJ}`, natural: 12, total, critRange: 20, ac: 17, dc: null, acBonus: 0, damage: null });
const pool = { candidates: [], meta: {}, ctx: {} as never, teams: {}, positions: {} };
const lignes = lignesDeDetour({ pnj: { id: PNJ, label: "Le chef gobelin" }, nom: "Redirect Attack", allies: [{ id: G1, label: "Gobelin 1" }, { id: G2, label: "Gobelin 2" }] });

describe("V4-184 (esquisse A) — Détourner l'attaque à la table", () => {
  it("une ligne par allié, pour le MJ, sans CA ni PV", () => {
    expect(lignes.map((l) => l.view)).toEqual([
      { user_id: null, actor_label: "Le chef gobelin", rule_key: DETOURNER_L_ATTAQUE, activation_id: `detour:${PNJ}:${G1}`, label: "Redirect Attack : Gobelin 1 prend sa place", changes_outcome: null },
      { user_id: null, actor_label: "Le chef gobelin", rule_key: DETOURNER_L_ATTAQUE, activation_id: `detour:${PNJ}:${G2}`, label: "Redirect Attack : Gobelin 2 prend sa place", changes_outcome: null },
    ]);
    expect(lignes[0]!.choice.detour).toEqual({ pnj: PNJ, allie: G1 });
  });

  it("le coup touche : la fenêtre s'ouvre avec les lignes du MJ", async () => {
    ouvertes.length = 0;
    const r = await interveneOnRoll(supabase, { campaignId: CAMP, combat: null, roll: jet(18), pool, label: "Bram attaque le chef gobelin : 18", resume: {}, locale: "fr", callerIsGm: false, pnjSiTouche: lignes });
    expect(r).toEqual({ kind: "window", windowId: "fenetre-1" });
    expect(ouvertes[0]!.choices).toHaveLength(2);
    expect(ouvertes[0]!.state.choices).toEqual(lignes.map((l) => l.choice));
  });

  it("le coup rate : pas de fenêtre pour elle", async () => {
    ouvertes.length = 0;
    const r = await interveneOnRoll(supabase, { campaignId: CAMP, combat: null, roll: jet(10), pool, label: "Bram attaque le chef gobelin : 10", resume: {}, locale: "fr", callerIsGm: false, pnjSiTouche: lignes });
    expect(r.kind).toBe("continue");
    expect(ouvertes).toHaveLength(0);
  });
});
