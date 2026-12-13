import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { CharacterActionContext } from "@/src/server/services/characterActions";

/**
 * V4-137 — l'arme de pacte : l'ordre qui protège l'ancien lien (poser, activer,
 * puis seulement rompre l'ancien), et la phrase du solo. La base est simulée :
 * le sac, l'activation, la suppression des effets.
 */

vi.mock("server-only", () => ({}));

const journal: string[] = [];
let activationOk = true;
vi.mock("@/src/server/services/featureActivation", () => ({
  activateFeature: async (_s: unknown, p: { variantId: string | null; armeLiee: string }) => {
    journal.push(`activer ${p.armeLiee} ${p.variantId ?? "-"}`);
    return activationOk ? { ok: true, changes: ["lié"], applied: [] } : { ok: false, reason: "budget_exhausted" };
  },
}));
vi.mock("@/src/server/services/inventoryActions", () => ({
  poserArmeDePacteInvoquee: async (_s: unknown, p: { weaponKey: string; newId: string }) => {
    journal.push(`poser ${p.weaponKey}`);
    return { itemId: "neuve" };
  },
  retirerArmesDePacteInvoquees: async (_s: unknown, p: { garder?: string; seulement?: string }) => {
    journal.push(`retirer garder=${p.garder ?? "-"} seulement=${p.seulement ?? "-"}`);
  },
}));
vi.mock("@/src/server/repos/activeEffects", () => ({
  deleteFeatureEffect: async (_s: unknown, id: string) => {
    journal.push(`rompre ${id}`);
  },
}));
vi.mock("@/src/server/services/permissions", () => ({ isWorldAdmin: async () => false }));
vi.mock("@/src/server/services/turnBudgetWrite", () => ({ lireTourDuPj: async () => null }));
vi.mock("@/src/server/services/characterActions", () => ({ resolveCharacterActionContext: async () => null }));

const { lierArmeDePacte, pacteDeLaLameSolo } = await import("./armeDePacte");
const supabase = {} as SupabaseClient<Database>;

const ctx = (aptitudes: string[], tenue = true) =>
  ({
    entityId: "pj",
    entityName: "Vesper",
    worldId: "w",
    sheet: { features: aptitudes.map((key) => ({ key })) },
    activeEffects: [{ ruleKey: "pact-of-the-blade", effectId: "pact-weapon-necrotic", instanceId: "ancien", item: "item:vieille" }],
    inventoryData: { items: [{ id: "rapiere", ref: { kind: "rule", key: "rapier" }, qty: 1, equipped: tenue }] },
    weaponByKey: { rapier: { isRanged: false, properties: ["finesse"], damageType: "piercing" } },
    ruleNameByKey: { rapier: "Rapière" },
  }) as unknown as CharacterActionContext;

const base = { entityId: "pj", campaignId: "c", callerId: "u", callerIsGm: false, locale: "fr" as const };

beforeEach(() => {
  journal.length = 0;
  activationOk = true;
});

describe("V4-137 — lier ou invoquer l'arme de pacte", () => {
  it("invoque : pose l'arme, l'active, puis rompt l'ancien lien et retire les autres armes invoquées", async () => {
    const r = await lierArmeDePacte(supabase, { ...base, ctx: ctx(["pact-of-the-blade"]), invoquer: "longsword", type: "radiant" });
    expect(r).toMatchObject({ ok: true, itemId: "neuve" });
    expect(journal).toEqual(["poser longsword", "activer neuve radiant", "rompre ancien", "retirer garder=neuve seulement=-"]);
  });

  it("un refus retire seulement l'arme qu'on venait d'invoquer : l'ancien lien reste", async () => {
    activationOk = false;
    const r = await lierArmeDePacte(supabase, { ...base, ctx: ctx(["pact-of-the-blade"]), invoquer: "longsword", type: null });
    expect(r).toMatchObject({ ok: false, reason: "budget_exhausted" });
    expect(journal).toEqual(["poser longsword", "activer neuve -", "retirer garder=- seulement=neuve"]);
  });

  it("refuse une arme à distance ou inconnue, sans rien écrire", async () => {
    const r = await lierArmeDePacte(supabase, { ...base, ctx: ctx(["pact-of-the-blade"]), invoquer: "longbow", type: null });
    expect(r).toMatchObject({ ok: false, reason: "weapon_not_allowed" });
    expect(journal).toEqual([]);
  });

  it("sans l'aptitude, rien", async () => {
    expect(await lierArmeDePacte(supabase, { ...base, ctx: ctx([]), lier: "rapiere", type: null })).toMatchObject({ ok: false, reason: "feature_not_owned" });
  });
});

describe("V4-137 — la phrase du solo", () => {
  const dire = (c: CharacterActionContext, text: string) => pacteDeLaLameSolo(supabase, { ctx: c, campaignId: "c", callerId: "u", locale: "fr", text, enCombat: false });

  it("« je lie ma rapière à mon pacte, dégâts psychiques » lie l'arme du sac", async () => {
    const r = await dire(ctx(["pact-of-the-blade"]), "Je lie ma rapière à mon pacte, dégâts psychiques");
    expect(journal[0]).toBe("activer rapiere psychic");
    expect(r?.fait).toContain("lie son arme au pacte, ses dégâts psychiques");
  });

  it("sans arme nommée : celle qu'on tient", async () => {
    await dire(ctx(["pact-of-the-blade"]), "J'appelle mon arme de pacte");
    expect(journal[0]).toBe("activer rapiere -");
  });

  it("sans arme nommée ni tenue : une épée longue invoquée", async () => {
    await dire(ctx(["pact-of-the-blade"], false), "J'appelle mon arme de pacte");
    expect(journal[0]).toBe("poser longsword");
  });

  it("une phrase sans pacte, ou une fiche sans l'aptitude : rien n'est lu", async () => {
    expect(await dire(ctx(["pact-of-the-blade"]), "Je frappe le garde")).toBeNull();
    expect(await dire(ctx([]), "J'invoque mon arme de pacte")).toBeNull();
    expect(journal).toEqual([]);
  });
});
