import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { emptyScene, type SceneState } from "@/src/core/rules/scene";
import { zFaitsQuiPesent } from "@/src/core/worldgen/history/sim/faits";

/** V4-216 — la base est simulée ; on vérifie ce qu'un combat contre une bande laisse dans la scène. */
const base = { scene: null as SceneState | null, ecritures: 0 };

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/campaigns", () => ({ getCampaignById: async () => ({ world_id: "w" }) }));
vi.mock("@/src/server/services/worlds", async () => {
  const { GREGORIAN_CALENDAR } = await import("@/src/core/calendar/defaultCalendar");
  return { getCalendar: async () => ({ ...GREGORIAN_CALENDAR, currentDate: { year: 800, month: 6, day: 1, precision: "day" as const, end: null, label: null } }) };
});
vi.mock("@/src/server/repos/sceneStates", () => ({
  getSceneState: async () => base.scene,
  putSceneState: async (_s: unknown, p: { state: SceneState }) => {
    base.scene = p.state;
    base.ecritures++;
  },
}));

const { apresLeCombatDeLaBande } = await import("./bandes");
const supabase = {} as SupabaseClient<Database>;
const finir = (morts: string[], gagne = true) => apresLeCombatDeLaBande(supabase, { campaignId: "c", callerId: "u", scene: base.scene!, gagne, morts: new Set(morts) });

beforeEach(() => {
  base.scene = { ...emptyScene("route"), bandeCroisee: { id: "bande:780:v", chef: "Aude", effectif: 40, repaire: "un moulin abandonné", creatures: ["a", "b", "aude"], chefId: "aude" } };
  base.ecritures = 0;
});

describe("apresLeCombatDeLaBande (V4-216)", () => {
  it("les morts et le chef tombé attendent le pas annuel ; la scène oublie la rencontre", async () => {
    const phrases = await finir(["a", "aude"]);
    expect(phrases[0]).toContain("Aude");
    expect(phrases[1]).toContain("un moulin abandonné");
    expect(base.scene!.bandeCroisee).toBeUndefined();
    expect(base.scene!.faitsQuiPesent).toMatchObject([{ genre: "bande_touchee", bande: "bande:780:v", force: 2, chefs: 1, source: "personnage" }]);
    expect(zFaitsQuiPesent.safeParse(base.scene!.faitsQuiPesent).success).toBe(true);
  });

  it("les morts d'un autre combat ne la concernent pas", async () => {
    expect(await finir(["rat"])).toEqual([]);
    expect(base.ecritures).toBe(0);
    expect(base.scene!.bandeCroisee).toBeDefined();
  });
});
