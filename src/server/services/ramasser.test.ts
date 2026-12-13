import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { SceneState } from "@/src/core/rules/scene";

vi.mock("server-only", () => ({}));

const lue = vi.fn<() => Promise<SceneState | null>>();
const ecrite = vi.fn();
const equiper = vi.fn();
vi.mock("@/src/server/repos/sceneStates", () => ({
  getSceneState: () => lue(),
  putSceneState: (_s: unknown, p: unknown) => ecrite(p),
}));
let lignes: { entity_id: string; pos_x: number | null; pos_y: number | null }[] = [];
vi.mock("@/src/server/repos/combats", () => ({ listCombatParticipants: async () => lignes }));
vi.mock("@/src/server/services/inventoryActions", () => ({ setItemEquipped: (_s: unknown, p: unknown) => equiper(p) }));

const { ramasserDuSol } = await import("./ramasser");

const supabase = {} as SupabaseClient<Database>;
const scene = {
  locationId: "auberge",
  room: { locationId: "auberge", name: "Salle commune" },
  auSol: [
    { entityId: "pj", itemId: "epee", label: "Épée longue", locationId: "auberge", room: "Salle commune" },
    { entityId: "pj", itemId: "dague", label: "Dague", locationId: "rue", room: null },
  ],
} as unknown as SceneState;
const appel = (itemId: string) => ramasserDuSol(supabase, { campaignId: "c", entityId: "pj", itemId, callerId: "u" });

describe("ramasserDuSol (V4-180, esquisse C)", () => {
  beforeEach(() => {
    lue.mockReset().mockResolvedValue(scene);
    ecrite.mockReset();
    equiper.mockReset().mockResolvedValue({ ok: true });
  });

  it("rééquipe l'objet lâché ici et le retire du sol", async () => {
    expect(await appel("epee")).toEqual({ ok: true });
    expect(equiper).toHaveBeenCalledWith(expect.objectContaining({ entityId: "pj", itemId: "epee", equipped: true }));
    const { state } = ecrite.mock.calls[0][0] as { state: SceneState };
    expect(state.auSol?.map((o) => o.itemId)).toEqual(["dague"]);
  });

  it("refuse un objet lâché ailleurs, sans rien écrire", async () => {
    expect(await appel("dague")).toEqual({ ok: false, reason: "not_here" });
    expect(equiper).not.toHaveBeenCalled();
    expect(ecrite).not.toHaveBeenCalled();
  });

  it("oublie un objet qui n'est plus dans le sac", async () => {
    equiper.mockResolvedValue({ error: "item_not_found" });
    expect(await appel("epee")).toEqual({ ok: false, reason: "item_not_found" });
    const { state } = ecrite.mock.calls[0][0] as { state: SceneState };
    expect(state.auSol?.map((o) => o.itemId)).toEqual(["dague"]);
  });
});

describe("ramasser en combat sur le plan (V4-180)", () => {
  const surLePlan = {
    ...scene,
    activeCombatId: "c1",
    auSol: [{ entityId: "pj", itemId: "epee", label: "Épée longue", locationId: "auberge", room: "Salle commune", point: { x: 3, y: 3 } }],
  } as unknown as SceneState;
  beforeEach(() => {
    lue.mockReset().mockResolvedValue(surLePlan);
    ecrite.mockReset();
    equiper.mockReset().mockResolvedValue({ ok: true });
  });

  it("à portée de main, il ramasse", async () => {
    lignes = [{ entity_id: "pj", pos_x: 4, pos_y: 3 }];
    expect(await appel("epee")).toEqual({ ok: true });
  });

  it("trop loin, il doit d'abord s'approcher", async () => {
    lignes = [{ entity_id: "pj", pos_x: 9, pos_y: 3 }];
    expect(await appel("epee")).toEqual({ ok: false, reason: "too_far" });
    expect(equiper).not.toHaveBeenCalled();
  });
});
