import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { PendingRequest } from "@/src/core/schemas/runtimeState";
import type { CharacterActionContext } from "@/src/server/services/characterActions";

/**
 * V4-172 — le moine dans le tour solo. La base est simulée : le compte du
 * tour (ses usages « une fois »), les activations de la fiche, la ligne de la
 * cible, les effets qui durent du combat.
 */

vi.mock("server-only", () => ({}));

let once: Record<string, string> = {};
const activations: { ruleKey: string; activationId: string; variantId: string | null; targetParticipantIds: readonly string[] }[] = [];
let reussite: { ok: true; changes: string[] } | { ok: false; reason: string } = { ok: true, changes: [] };
let pvCible = 12;
const fins: unknown[] = [];
const depenses: unknown[] = [];

vi.mock("@/src/server/services/turnBudgetWrite", () => ({
  lireTourDuPj: async () => ({ ligne: { id: "p-pj" }, lignes: [{ id: "p-pj" }, { id: "p-garde" }], usage: { reaction_at: null, once }, budget: { at: "2:0", action: 0, bonus: 1, attacks: 0, extraNotMagic: 0, gestures: 1 }, stamp: "2:0" }),
  reecrireLesUsagesDuTour: async (_s: unknown, _p: unknown, f: (o: Record<string, string>, stamp: string) => Record<string, string>) => {
    once = f(once, "2:0");
    return true;
  },
  depenserGesteSolo: async (_s: unknown, p: unknown) => {
    depenses.push(p);
    return { budget: { at: "2:0", action: 0, bonus: 1, attacks: 0, extraNotMagic: 0, gestures: 2 }, over: false, neuf: false, lu: {} };
  },
}));
vi.mock("@/src/server/repos/combats", () => ({ getCombatParticipantById: async () => ({ id: "p-garde", hp_current: pvCible }) }));
vi.mock("@/src/server/repos/activeEffects", () => ({
  listFeatureEffectsForBearers: async () => [
    { id: "eff-1", combat_participant_id: "p-garde", payload: { effectId: "quivering-palm", activationId: "quivering-palm", source: "pj-1", conditions: [], endsOn: [], concentration: false, tokenGrants: null, tokenUsesLeft: 0, startedRound: 1 } },
  ],
}));
vi.mock("@/src/server/services/featureActivation", () => ({
  activateFeature: async (_s: unknown, p: (typeof activations)[number]) => {
    activations.push(p);
    return reussite.ok ? { ok: true, changes: reussite.changes, applied: [], used: {}, overBudget: false, targets: [] } : reussite;
  },
}));
vi.mock("@/src/server/services/effectExpiry", () => ({
  expireFeatureEffects: async (_s: unknown, p: unknown) => {
    fins.push(p);
    return [];
  },
}));
vi.mock("@/src/server/services/permissions", () => ({ isWorldAdmin: async () => true }));

const { moineALaPose, payerLaFrappeDuMoine, jouerTechniquesDuMoine, moineSolo } = await import("./moineSolo");

const supabase = {} as SupabaseClient<Database>;
const aptitudes = ["monk-martial-arts", "monk-monks-focus", "monk-stunning-strike", "open-hand-technique", "open-hand-quivering-palm"];
const ctx = {
  entityId: "pj-1",
  entityName: "Lin",
  worldId: "w",
  sheet: { martialArtsDie: 8, features: aptitudes.map((key) => ({ key })), attacksPerAction: 2 },
  inventoryData: { items: [{ id: "baton", equipped: true, ref: { kind: "rule", key: "quarterstaff" } }] },
  weaponByKey: { quarterstaff: { damageDice: "1d6", damageType: "bludgeoning", versatileDamageDice: "1d8", properties: ["versatile"], isRanged: false, masteryKey: null, category: "simple" } },
} as unknown as CharacterActionContext;
const base = { campaignId: "c", callerId: "u", locale: "fr" as const };

beforeEach(() => {
  once = {};
  activations.length = 0;
  fins.length = 0;
  depenses.length = 0;
  reussite = { ok: true, changes: [] };
  pvCible = 12;
});

describe("à la pose", () => {
  it("Déluge à mains nues avec renversement et étourdissement", () => {
    const r = moineALaPose({ ctx, text: "déluge de coups pour l'étourdir et le renverser", itemId: "unarmed" })!;
    expect(r.pending).toEqual({ monk_strike: "flurry", monk_techniques: ["stunning", "topple"] });
  });

  it("au bâton : la Frappe étourdissante seule ; sans dé d'Arts martiaux, rien", () => {
    expect(moineALaPose({ ctx, text: "je l'étourdis", itemId: "baton" })!.pending).toEqual({ monk_techniques: ["stunning"] });
    const enArmure = { ...ctx, sheet: { ...ctx.sheet, martialArtsDie: undefined } } as unknown as CharacterActionContext;
    expect(moineALaPose({ ctx: enArmure, text: "je l'étourdis", itemId: "unarmed" })).toBeNull();
  });
});

describe("la frappe se paie à la résolution", () => {
  it("la première frappe du Déluge l'ouvre par la fiche ; la suivante est comptée sans rien payer", async () => {
    const a = await payerLaFrappeDuMoine(supabase, { ctx, ...base, frappe: "flurry" });
    expect(a.cout).toEqual({ kind: "none" });
    expect(activations[0]).toMatchObject({ ruleKey: "monk-monks-focus", activationId: "flurry-of-blows" });
    expect(once["moine:deluge"]).toBe("2:0|1");
    const b = await payerLaFrappeDuMoine(supabase, { ctx, ...base, frappe: "flurry" });
    expect(b.cout).toEqual({ kind: "none" });
    expect(activations).toHaveLength(1);
    expect(once["moine:deluge"]).toBe("2:0|0");
  });

  it("sans point de Credo, la frappe reste celle d'action Bonus", async () => {
    reussite = { ok: false, reason: "not_enough_resource" };
    const r = await payerLaFrappeDuMoine(supabase, { ctx, ...base, frappe: "flurry" });
    expect(r.cout).toEqual({ kind: "bonus" });
    expect(r.faits[0]).toMatch(/plus de point de Credo/);
  });
});

describe("aux dégâts", () => {
  const pending = { target_id: "participant:p-garde", monk_techniques: ["stunning", "topple"] } as unknown as PendingRequest;

  it("chaque technique est l'activation de sa fiche sur la cible", async () => {
    await jouerTechniquesDuMoine(supabase, { ctx, pending, ...base });
    expect(activations.map((a) => [a.ruleKey, a.variantId, a.targetParticipantIds])).toEqual([
      ["monk-stunning-strike", null, ["p-garde"]],
      ["open-hand-technique", "topple", ["p-garde"]],
    ]);
  });

  it("une cible tombée à 0 PV ne reçoit plus rien", async () => {
    pvCible = 0;
    expect(await jouerTechniquesDuMoine(supabase, { ctx, pending, ...base })).toEqual([]);
    expect(activations).toHaveLength(0);
  });
});

describe("la phrase libre", () => {
  it("met fin aux vibrations sur la créature qui les porte : une attaque, la sauvegarde, l'effet tombe", async () => {
    const r = await moineSolo(supabase, { ctx, ...base, text: "je fais éclater les vibrations", enCombat: true });
    expect(depenses[0]).toMatchObject({ cout: { kind: "attack" } });
    expect(activations[0]).toMatchObject({ activationId: "quivering-palm-end", targetParticipantIds: ["p-garde"] });
    expect(fins[0]).toMatchObject({ events: [{ kind: "dismissed", effectInstanceId: "eff-1" }] });
    expect(r!.fait).toMatch(/met fin aux vibrations/);
  });

  it("Patience défensive avec un point de Credo", async () => {
    await moineSolo(supabase, { ctx, ...base, text: "patience défensive, je dépense un point de credo", enCombat: true });
    expect(activations[0]).toMatchObject({ ruleKey: "monk-monks-focus", activationId: "patient-defense-focus" });
  });
});
