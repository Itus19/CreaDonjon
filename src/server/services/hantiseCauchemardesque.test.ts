import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { emptyScene, type SceneState } from "@/src/core/rules/scene";
import type { Rng } from "@/src/core/dice/rng";

vi.mock("server-only", () => ({}));
let effets: { id: string; entity_id: string; label: string; source_key: string; modifiers: unknown; duration: unknown; payload: unknown }[] = [];
vi.mock("@/src/server/repos/activeEffects", () => ({ listFeatureEffectsForBearers: async () => effets }));

const { hantiseDeLaNuit } = await import("./hantiseCauchemardesque");
const supabase = {} as SupabaseClient<Database>;
/** Chaque dé tombe sur sa face `n` (nextInt rend n - 1). */
const de = (n: number): Rng => ({ nextInt: (max) => Math.min(n, max) - 1 });

const hantee = (dernierJour?: number): SceneState => ({
  ...emptyScene("chambre", { day: 3, hour: 22, minute: 0 }),
  hantises: { pj: [{ entityId: "guenaude", nom: "la guenaude", dc: 14, ...(dernierJour !== undefined ? { dernierJour } : {}) }] },
});

describe("hantiseDeLaNuit (V4-184)", () => {
  it("sans guenaude, rien", async () => {
    expect(await hantiseDeLaNuit(supabase, { scene: emptyScene("chambre"), entityId: "pj", campaignId: "c", jour: 3, modSagesse: 0, rng: de(1) })).toBeNull();
  });
  it("une fois par jour", async () => {
    expect(await hantiseDeLaNuit(supabase, { scene: hantee(3), entityId: "pj", campaignId: "c", jour: 3, modSagesse: 0, rng: de(1) })).toBeNull();
  });
  it("sauvegarde ratée : le repos perdu, 3d6 dégâts psychiques, la guenaude marquée pour ce jour", async () => {
    effets = [];
    const h = await hantiseDeLaNuit(supabase, { scene: hantee(), entityId: "pj", campaignId: "c", jour: 3, modSagesse: 1, rng: de(4) });
    expect(h?.tourmente).toMatchObject({ degats: 12, drain: { bearer: "pj", source: "guenaude", modifiers: [{ target: "hp.max", op: "add", value: -12 }], untilRest: "long" } });
    expect(h?.phrase).toContain("Sagesse 5 contre DD 14");
    expect(h?.scene.hantises?.pj).toEqual([{ entityId: "guenaude", nom: "la guenaude", dc: 14, dernierJour: 3 }]);
  });
  it("sauvegarde réussie : il dort malgré tout", async () => {
    const h = await hantiseDeLaNuit(supabase, { scene: hantee(), entityId: "pj", campaignId: "c", jour: 3, modSagesse: 0, rng: de(15) });
    expect(h?.tourmente).toBeNull();
    expect(h?.phrase).toContain("tu tiens bon");
  });
  it("sous Protection contre le mal et le bien, le sort échoue", async () => {
    effets = [{ id: "e1", entity_id: "pj", label: "Protection contre le mal et le bien", source_key: "protection-from-evil-and-good", modifiers: [], duration: {}, payload: {} }];
    const h = await hantiseDeLaNuit(supabase, { scene: hantee(), entityId: "pj", campaignId: "c", jour: 3, modSagesse: 0, rng: de(1) });
    expect(h?.tourmente).toBeNull();
    expect(h?.phrase).toContain("Protection contre le mal et le bien");
  });
});
