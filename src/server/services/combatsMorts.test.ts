import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";

/**
 * V4-175 (esquisse A) — le détail du combat du MJ dit, pour chaque ligne morte, depuis combien de minutes de jeu :
 * un PJ à trois échecs (son état de jeu), une créature sans fiche à 0 PV (`zero_hp_at`). Un PJ mourant n'est pas
 * mort. La base est simulée.
 */
vi.mock("server-only", () => ({}));
const C = "11111111-1111-4111-8111-111111111111";
const lignes = [
  { id: "aldric", entity_id: "e-aldric", source_kind: "entity", hp_current: 0 },
  { id: "ysolde", entity_id: "e-ysolde", source_kind: "entity", hp_current: 0 },
  { id: "sergent", entity_id: null, source_kind: "monster", hp_current: 0, zero_hp_at: { combat: { id: C, round: 2 } } },
  { id: "orc", entity_id: null, source_kind: "monster", hp_current: 5, zero_hp_at: null },
];
vi.mock("@/src/server/repos/combats", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getCombatById: async () => ({ id: C, campaign_id: "camp", status: "running", round: 6 }),
  listCombatParticipants: async () => lignes,
}));
vi.mock("@/src/server/repos/blocks", () => ({ listBlocksByTypeForEntities: async () => [] }));
vi.mock("@/src/server/repos/runtimeState", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  listRuntimeStatesForCampaign: async () => [
    { entity_id: "e-aldric", state: { death_saves: { success: 0, fail: 3 }, died_at: { combat: { id: C, round: 4 } } } },
    { entity_id: "e-ysolde", state: { death_saves: { success: 1, fail: 2 } } },
  ],
}));
vi.mock("@/src/server/repos/sceneStates", async (importOriginal) => ({ ...(await importOriginal<object>()), getSceneState: async () => null }));

const { getCombatDetail } = await import("./combats");

describe("V4-175 — les morts dans le détail du combat", () => {
  it("PJ mort au round 4, monstre tombé au round 2 ; la mourante et le vivant n'ont rien", async () => {
    const d = await getCombatDetail({} as SupabaseClient<Database>, C);
    const mort = (id: string) => d?.participants.find((p) => p.id === id)?.mort;
    expect(mort("aldric")?.minutes).toBeCloseTo(0.2);
    expect(mort("sergent")?.minutes).toBeCloseTo(0.4);
    expect(mort("ysolde")).toBeUndefined();
    expect(mort("orc")).toBeUndefined();
  });
});
