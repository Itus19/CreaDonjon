import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Voyage } from "@/src/core/voyage/etat";

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/blocks", () => ({ listBlocksByTypesForEntities: async () => [] }));
vi.mock("@/src/server/repos/relations", () => ({ listPartOfRelationsForWorld: async () => [] }));
vi.mock("@/src/server/services/worlds", () => ({ getCalendar: async () => ({ months: [], weekDays: [], yearLength: 360 }) }));
vi.mock("@/src/server/services/tableSettings", () => ({ readGameSeed: async () => 0 }));

const { loadWeatherContext } = await import("./sceneWeather");
const supabase = {} as SupabaseClient<Database>;

const voyage = (kmFaits: number): Voyage => ({
  originSiteId: "a",
  destinationSiteId: "b",
  destinationName: "B",
  moyen: "pied",
  troncons: [{ from: "a", to: "b", toName: "B", kind: "road", km: 40, terrain: "forest", rythme: "normal", kmh: 4.8, ciel: { from: { biome: "tundra", seed: 1 }, to: { biome: "hot_desert", seed: 2 } } }],
  index: 0,
  kmFaits,
  minutesCeJour: 0,
  derniereMarche: null,
  arret: null,
});

describe("la météo de la route (V3.2-228)", () => {
  it("est celle de la ville la plus proche : glaciale au départ de la toundra, chaude près du désert", async () => {
    const depart = await loadWeatherContext(supabase, { worldId: "w", campaignId: "c", locationId: "route", voyage: voyage(5) });
    const arrivee = await loadWeatherContext(supabase, { worldId: "w", campaignId: "c", locationId: "route", voyage: voyage(35) });
    expect(depart.climate.meanTempC).toBeLessThan(0);
    expect(arrivee.climate.meanTempC).toBeGreaterThan(20);
    expect(depart.seed).not.toBe(arrivee.seed);
    expect(depart.buildingHint).toBe(false);
  });
});
