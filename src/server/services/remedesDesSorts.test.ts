import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Consequence } from "@/src/core/rules/afflictions";
import type { ActiveDurableEffect } from "@/src/core/rules/durableEffects";
import type { Database } from "@/src/types/database";

const base = vi.hoisted(() => ({ effets: [] as unknown[], jouees: [] as unknown[] }));
vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => null }));
vi.mock("@/src/server/services/afflictions", () => ({ MOTEUR_DES_AFFLICTIONS: {} }));
vi.mock("@/src/server/services/afflictionsEnBase", () => ({
  porteursDeLaCampagne: async () => ({ porteurs: [{ cle: "pj", nom: "Ada", entityId: "pj", participant: null, estPj: true }], combatId: null }),
  effetsDesPorteurs: async () => base.effets,
  jetsDuPorteur: async () => ({ sauvegarde: () => 1, de: () => 1 }),
  epuisementDuPorteur: async () => 0,
  jouerLaConsequence: async (_: unknown, p: { consequence: Consequence }) => {
    base.jouees.push(p.consequence);
    return p.consequence.faits;
  },
}));

const { estUnRemede, soignerParLeSort } = await import("./remedesDesSorts");
const { dependanceDe, prendreUneSubstance } = await import("@/src/core/rules/afflictions");
const { regleDeDependance } = await import("@/src/core/rules/dependance");
const { zDependenceBlockData } = await import("@/src/core/schemas/rule-blocks/substance");

/** Une table inventée : une prise de trop suffit, trois réussites guérissent. */
const degre = { dc: 10, first_save_at: 2, delay_days: 1, successes: 3, withdrawal: { kind: "exhaustion", levels: 1, resists_rest: false } };
const TABLE = zDependenceBlockData.parse({ save: "con", window_days: 7, dc_per_dose: 2, dc_per_day: 2, care_dc: 15, degrees: { mild: degre, moderate: degre, severe: degre } });
const REGLE = regleDeDependance(TABLE, { degree: "moderate" })!;
const supabase = {} as SupabaseClient<Database>;
const lancer = (sort: "lesser-restoration" | "greater-restoration", cible = "pj") => soignerParLeSort(supabase, { campaignId: "c", worldId: "m", callerId: "u", cible, sort });

/** Deux prises rapprochées et un jet raté : Ada dépend. */
function dependante(): ActiveDurableEffect[] {
  let effets: ActiveDurableEffect[] = [];
  for (const maintenant of [0, 60]) {
    const { consequence: c } = prendreUneSubstance(effets, { porteur: "pj", source: "pj", qui: "Ada", round: null, maintenant, substance: "opium", nom: "Opium", regle: REGLE }, { sauvegarde: () => 1, de: () => 1 });
    effets = [...effets.filter((e) => !c.retirer.includes(e.instanceId)).map((e) => c.remplacer.find((r) => r.instanceId === e.instanceId) ?? e), ...c.poser];
  }
  return effets;
}

describe("V4-218 — un sort soigne une dépendance", () => {
  beforeEach(() => {
    base.effets = dependante();
    base.jouees = [];
  });

  it("Restauration partielle compte pour une réussite, Restauration suprême guérit", async () => {
    const avant = dependanceDe(base.effets as ActiveDurableEffect[], "pj", "opium")!;
    expect(avant.affliction?.dependance?.installee).toBeDefined();
    await lancer("lesser-restoration");
    expect((base.jouees[0] as Consequence).remplacer[0]?.affliction?.dependance?.installee).toMatchObject({ reussites: 1 });
    await lancer("greater-restoration");
    expect((base.jouees[1] as Consequence).retirer).toEqual([avant.instanceId]);
  });

  it("rien pour une cible inconnue, ni pour une personne sans affliction, ni pour un autre sort", async () => {
    expect(await lancer("greater-restoration", "entity:pnj")).toEqual([]);
    base.effets = [];
    expect(await lancer("greater-restoration")).toEqual([]);
    expect(base.jouees).toEqual([]);
    expect(estUnRemede("fireball")).toBe(false);
  });
});
