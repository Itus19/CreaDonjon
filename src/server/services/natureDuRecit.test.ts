import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { DEFAULT_CALENDAR } from "@/src/core/calendar/defaultCalendar";
import type { SceneState } from "@/src/core/rules/scene";
import { climateOf, DEFAULT_WORLD_CLIMATE } from "@/src/core/weather/climate";
import type { WeatherContext } from "@/src/core/weather/sceneWeather";

/** V4-81 — où le récit reçoit des détails de nature ; la base est simulée. */
const SITE = { id: "s1", name: "Sorbe", stateId: null, cultureId: null, notable: false, settlement: { __v: 1, seed: 7, population: 100, zone: "bourg", wealth: "correcte", biome: "taiga", peoples: [], trades: [] } };
const lectures = { carte: 0, especes: 0, panne: false };
vi.mock("server-only", () => ({}));
vi.mock("@/src/server/services/marche", () => ({ marchesDe: async () => ((lectures.carte += 1), { world: { seed: 3, sites: [SITE], links: [] }, commerce: {}, siteDeLaPage: new Map([["ville", "s1"]]) }) }));
vi.mock("@/src/server/repos/campaigns", () => ({ getCampaignTableSettingsRaw: async () => ({ world_seed: 42 }) }));
vi.mock("@/src/server/repos/relations", () => ({ listPartOfRelationsForWorld: async () => [{ source_entity_id: "bois", target_entity_id: "ville" }] }));
vi.mock("@/src/server/services/plantes", () => ({}));
vi.mock("@/src/server/services/pagesDeLaNature", () => ({
  blocsDEspece: async () => {
    lectures.especes += 1;
    if (lectures.panne) throw new Error("injoignable");
    return [];
  },
  especesConnues: () => new Set(),
}));

import { natureDuRecit } from "./natureDuRecit";

const calendar = { ...DEFAULT_CALENDAR, currentDate: { year: 10, month: 7, day: 1, precision: "day" as const, end: null, label: null } };
const contexte: WeatherContext = { climate: climateOf({ biome: "taiga" }, DEFAULT_WORLD_CLIMATE), seed: 5, calendar, roomBlocks: [], buildingHint: false, elevationM: null, biome: "taiga" };
const lire = (locationId: string, motsDuLieu: string, plus: Partial<SceneState> = {}, ctx = contexte) =>
  natureDuRecit({} as SupabaseClient<Database>, {
    scene: { locationId, time: { day: 1, hour: 10, minute: 0 }, lighting: "bright", activeCombatId: null, room: null, ...plus } as unknown as SceneState,
    contexte: ctx, motsDuLieu, worldId: "w", campaignId: "c", playerEntityId: "pj",
  });

beforeEach(() => Object.assign(lectures, { carte: 0, especes: 0, panne: false }));

describe("V4-81 — la nature du récit", () => {
  it("dans les bois, des détails ; une plante commune du pays d'origine y porte son nom", async () => {
    const d = await lire("bois", "Le bois de Sorbe");
    expect(d.length).toBeGreaterThan(0);
    expect(d.join()).toContain("ne sait pas nommer");
    expect((await lire("bois", "Le bois de Sorbe", { terroir: { pj: "taiga" } })).join()).toContain("Une plante du pays");
  });

  it("dedans et en combat, rien, sans même lire la carte ; en ville, rien", async () => {
    expect(await lire("bois", "Le bois de Sorbe", {}, { ...contexte, buildingHint: true })).toEqual([]);
    expect(await lire("bois", "Le bois de Sorbe", { activeCombatId: "x" })).toEqual([]);
    expect(lectures).toMatchObject({ carte: 0, especes: 0 });
    expect(await lire("ville", "Sorbe")).toEqual([]);
    expect(lectures.especes).toBe(0);
  });

  it("une lecture en panne n'arrête pas le récit, et se dit au journal", async () => {
    const journal = vi.spyOn(console, "error").mockImplementation(() => undefined);
    lectures.panne = true;
    expect(await lire("bois", "Le bois de Sorbe")).toEqual([]);
    expect(journal).toHaveBeenCalled();
    journal.mockRestore();
  });
});
