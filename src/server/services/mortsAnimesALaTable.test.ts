import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";

/**
 * V4-195 (Animation des morts, à la table) — l'emprise de 24 heures suivie sur l'état de jeu du lanceur ; à
 * l'échéance, les morts-vivants cessent d'obéir et leurs lignes de combat changent de camp. Lectures simulées.
 */

let scene: { time: { day: number; hour: number; minute: number } } | null = { time: { day: 2, hour: 10, minute: 0 } };
let morts: { entityId: string; jusqua: number; cle: string }[] = [];
let combat: { id: string } | null = null;
const lignes: { id: string; entity_id: string | null; label: string; summoned_by: string | null; source_rule_key: string | null; is_ally: boolean; display_order: number }[] = [];
const camps: { id: string; isAlly: boolean }[] = [];

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => scene }));
vi.mock("@/src/server/services/runtimeState", () => ({
  getEntityRuntimeState: async () => ({ morts_animes: morts }),
  applyRuntimeStateChange: async (_s: unknown, p: { patch: { morts_animes: typeof morts } }) => {
    morts = p.patch.morts_animes;
    return {};
  },
}));
vi.mock("@/src/server/repos/combats", () => ({
  getActiveCombatForCampaign: async () => combat,
  listCombatParticipants: async () => lignes,
  updateCombatParticipant: async (_s: unknown, id: string, p: { isAlly: boolean }) => {
    camps.push({ id, isAlly: p.isAlly });
  },
}));

const { animerDesMortsALaTable, echeancesALaTable } = await import("./mortsAnimesALaTable");
const supabase = {} as SupabaseClient<Database>;
const base = { campaignId: "c", entityId: "pj", entityName: "Ilse", callerIsGm: false, callerId: "u" };
const MAINTENANT = 2 * 1440 + 600;

beforeEach(() => {
  scene = { time: { day: 2, hour: 10, minute: 0 } };
  morts = [];
  combat = null;
  lignes.length = 0;
  camps.length = 0;
});

describe("V4-195 — Animation des morts à la table", () => {
  it("le lancer note les morts animés (trois au 4e niveau) avec l'échéance des 24 heures de la scène", async () => {
    const faits = await animerDesMortsALaTable(supabase, { ...base, slotLevel: 4, variantId: "zombie" });
    expect(morts.map((m) => m.entityId)).toEqual(["Zombi 1", "Zombi 2", "Zombi 3"]);
    expect(morts.every((m) => m.jusqua === MAINTENANT + 1440 && m.cle === "zombie")).toBe(true);
    expect(faits[0]).toContain("jusqu'au jour 3, 10 h 00");
  });

  it("réaffirmer l'emprise : les plus proches de l'échéance, quatre au 3e niveau, sans en animer de nouveau", async () => {
    morts = Array.from({ length: 5 }, (_, i) => ({ entityId: `Squelette ${i + 1}`, jusqua: MAINTENANT + 10 + i, cle: "skeleton" }));
    await animerDesMortsALaTable(supabase, { ...base, slotLevel: 3, variantId: "reaffirm" });
    expect(morts).toHaveLength(5);
    expect(morts.filter((m) => m.jusqua === MAINTENANT + 1440).map((m) => m.entityId).sort()).toEqual(["Squelette 1", "Squelette 2", "Squelette 3", "Squelette 4"]);
  });

  it("à l'échéance, ils cessent d'obéir ; en combat, le MJ voit leurs lignes changer de camp", async () => {
    morts = [{ entityId: "Squelette 1", jusqua: MAINTENANT - 1, cle: "skeleton" }, { entityId: "Squelette 2", jusqua: MAINTENANT + 60, cle: "skeleton" }];
    combat = { id: "k" };
    lignes.push(
      { id: "l-pj", entity_id: "pj", label: "Ilse", summoned_by: null, source_rule_key: null, is_ally: true, display_order: 1 },
      { id: "l-1", entity_id: null, label: "Squelette 1", summoned_by: "l-pj", source_rule_key: "animate-dead", is_ally: true, display_order: 2 },
      { id: "l-2", entity_id: null, label: "Squelette 2", summoned_by: "l-pj", source_rule_key: "animate-dead", is_ally: true, display_order: 3 },
    );
    const faits = await echeancesALaTable(supabase, { ...base, callerIsGm: true });
    expect(morts.map((m) => m.entityId)).toEqual(["Squelette 2"]);
    expect(faits[0]).toContain("Squelette 1 cesse d'obéir à Ilse");
    expect(camps).toEqual([{ id: "l-1", isAlly: false }]);
  });

  it("sans mort-vivant, rien n'est lu au-delà de l'état de jeu", async () => {
    expect(await echeancesALaTable(supabase, base)).toEqual([]);
  });
});
