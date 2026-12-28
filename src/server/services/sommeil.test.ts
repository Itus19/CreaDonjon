import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { emptyScene, type SceneState } from "@/src/core/rules/scene";
import type { Voyage } from "@/src/core/voyage/etat";

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/services/marche", () => ({ marchesDe: async () => null }));
vi.mock("@/src/server/services/tableSettings", () => ({ readTableSettings: async () => ({ solo_road_danger: "perilous", world_seed: 5 }) }));

const { nuitDuSommeil } = await import("./sommeil");
const supabase = {} as SupabaseClient<Database>;

const voyage: Voyage = {
  originSiteId: "a",
  destinationSiteId: "b",
  destinationName: "B",
  moyen: "pied",
  troncons: [{ from: "a", to: "b", toName: "B", kind: "trail", km: 80, terrain: "mountain", rythme: "slow", kmh: 3.2 }],
  index: 0,
  kmFaits: 40,
  minutesCeJour: 480,
  derniereMarche: null,
  arret: "soir",
  graine: 5,
  regime: { stability: -60, grip: -60, crime: 60 },
};

describe("nuitDuSommeil (V3.2-229)", () => {
  it("sur un sentier de montagne périlleux, des nuits finissent coupées, à graine fixe", async () => {
    const coupees: number[] = [];
    for (let day = 1; day < 60; day++) {
      const scene: SceneState = { ...emptyScene("route", { day, hour: 22, minute: 0 }), voyage };
      const nuit = await nuitDuSommeil(supabase, { scene, minutes: 480, campaignId: "c", worldId: "w", perceptionPassive: 14 });
      const encore = await nuitDuSommeil(supabase, { scene, minutes: 480, campaignId: "c", worldId: "w", perceptionPassive: 14 });
      expect(encore).toEqual(nuit);
      if (nuit) coupees.push(nuit.minutesDormies);
      if (nuit?.rencontre) expect(nuit.rencontre.terrain).toBe("mountain");
    }
    expect(coupees.length).toBeGreaterThan(5);
  });

  it("sans voyage ni vie du lieu, la nuit va à son terme", async () => {
    expect(await nuitDuSommeil(supabase, { scene: emptyScene("chambre"), minutes: 480, campaignId: "c", worldId: "w", perceptionPassive: 10 })).toBeNull();
  });
});
