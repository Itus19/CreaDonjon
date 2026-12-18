import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { SceneState } from "@/src/core/rules/scene";
import type { CharacterActionContext } from "@/src/server/services/characterActions";

/**
 * V4-92 — les dangers du milieu en solo : le froid du lieu est annoncé au
 * premier tour, puis frappe au bout d'une heure ; la couverture du sac donne
 * l'avantage ; le verglas fait tomber au début d'un tour de combat.
 */

vi.mock("server-only", () => ({}));
let temperatureC = -25;
let precipitation = "none";
vi.mock("@/src/server/services/sceneWeather", () => ({ loadWeatherContext: async () => ({ elevationM: null, biome: "tundra" }) }));
vi.mock("@/src/core/weather/sceneWeather", () => ({
  weatherForScene: () => ({ weather: { temperatureC, precipitation, wind: "calm" }, exposure: "outdoor", cues: [] }),
}));
vi.mock("@/src/server/repos/entities", () => ({ getEntityById: async () => ({ name: "Col de Varn" }) }));
const supprimes: string[] = [];
vi.mock("@/src/server/repos/activeEffects", () => ({ deleteFeatureEffect: async (_s: unknown, id: string) => supprimes.push(id) }));
const ecrits: number[] = [];
vi.mock("@/src/server/services/runtimeState", () => ({
  getEntityRuntimeState: async () => ({ exhaustion: 0, conditions: [] }),
  applyRuntimeStateChange: async (_s: unknown, p: { patch: { exhaustion: number } }) => ecrits.push(p.patch.exhaustion),
}));
// Chaque d20 du serveur fait 1 : toute sauvegarde rate.
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: () => 0, next: () => 0 } }));

const { milieuAvantLeTour, milieuApresLeTemps } = await import("./milieuSolo");
const supabase = {} as SupabaseClient<Database>;

const ctx = (sac: { label: string; qty: number }[] = []) =>
  ({
    entityId: "kael",
    entityName: "Kael",
    worldId: "w",
    activeEffects: [],
    inventoryData: { items: sac.map((s, i) => ({ id: `i${i}`, ...s })) },
    ruleNameByKey: {},
    sheet: {
      savingThrows: { con: { mod: 0 }, dex: { mod: 0 } },
      abilities: { con: { score: 10 } },
      damageDefenses: { resist: [], vulnerable: [], immune: [] },
      speeds: {},
      armorWorn: "none",
      size: { value: "medium" },
      encumbrance: { carried: 0 },
    },
  }) as unknown as CharacterActionContext;

const scene = (milieu?: SceneState["milieu"]) => ({ locationId: "col", time: { day: 4, hour: 10, minute: 0 }, ...(milieu ? { milieu } : {}) }) as unknown as SceneState;

describe("V4-92 — le froid extrême en solo", () => {
  it("annoncé au premier tour, puis une sauvegarde ratée après une heure", async () => {
    temperatureC = -25;
    ecrits.length = 0;
    const c = ctx();
    const avant = await milieuAvantLeTour(supabase, { scene: scene(), ctx: c, campaignId: "c", worldId: "w", texte: "je monte vers le col", enCombat: false });
    expect(avant.dangers).toContain("froid_extreme");
    const t1 = await milieuApresLeTemps(supabase, { scene: scene(), avant, ctx: c, campaignId: "c", callerId: "u", texte: "je monte", minutes: 90, dort: false });
    expect(t1.faits[0]).toMatch(/Froid extrême/);
    expect(ecrits).toEqual([]);
    const t2 = await milieuApresLeTemps(supabase, { scene: t1.scene, avant, ctx: c, campaignId: "c", callerId: "u", texte: "je continue", minutes: 60, dort: false });
    expect(t2.faits.join(" ")).toMatch(/ratée : 1 niveau d'Épuisement/);
    expect(ecrits).toEqual([1]);
  });
  it("avec un manteau de fourrure, aucune sauvegarde", async () => {
    ecrits.length = 0;
    const c = ctx([{ label: "Manteau de fourrure", qty: 1 }]);
    const avant = await milieuAvantLeTour(supabase, { scene: scene(), ctx: c, campaignId: "c", worldId: "w", texte: "je marche", enCombat: false });
    const t1 = await milieuApresLeTemps(supabase, { scene: scene(), avant, ctx: c, campaignId: "c", callerId: "u", texte: "je marche", minutes: 10, dort: false });
    await milieuApresLeTemps(supabase, { scene: t1.scene, avant, ctx: c, campaignId: "c", callerId: "u", texte: "je marche", minutes: 300, dort: false });
    expect(ecrits).toEqual([]);
  });
  it("le verglas fait tomber au début d'un tour de combat", async () => {
    temperatureC = -3;
    precipitation = "rain";
    const avant = await milieuAvantLeTour(supabase, { scene: scene(), ctx: ctx(), campaignId: "c", worldId: "w", texte: "j'attaque", enCombat: true });
    expect(avant.effets).toEqual([{ action: "apply_condition", who: "kael", key: "prone" }]);
    expect(avant.faits[0]).toMatch(/Verglas/);
  });
});
