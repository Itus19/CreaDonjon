import { describe, expect, it, vi, beforeEach } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/activeEffects", () => ({ deleteFeatureEffect: vi.fn(), updateFeatureEffect: vi.fn() }));
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: vi.fn(async () => null) }));
vi.mock("@/src/server/services/afflictionsEnBase", () => ({
  effetsDesPorteurs: vi.fn(async () => []),
  jetsDuPorteur: vi.fn(),
  jouerLaConsequence: vi.fn(async () => []),
  porteursDeLaCampagne: vi.fn(async () => ({ porteurs: [], combatId: null })),
}));
vi.mock("@/src/server/services/characterActions", () => ({
  armeDuPersonnage: vi.fn((ctx: { arme?: unknown }, id: string) => (id === "dague" ? { label: "Dague", weapon: ctx.arme } : { error: "item_not_found" })),
  resolveCharacterActionContext: vi.fn(),
}));
vi.mock("@/src/server/services/campaigns", () => ({ getCampaign: vi.fn() }));
vi.mock("@/src/server/services/currencySystem", () => ({ readCurrencySystemForEntity: vi.fn(async () => null) }));
vi.mock("@/src/server/services/inventoryActions", () => ({ applyTrade: vi.fn(async () => ({ ok: true })) }));
vi.mock("@/src/server/services/turnBudgetWrite", () => ({ spendTurnBudgetFor: vi.fn(async () => null) }));

import { enduire, poisonDuSrd } from "@/src/core/rules/afflictions";
import { deleteFeatureEffect, updateFeatureEffect } from "@/src/server/repos/activeEffects";
import { jouerLaConsequence } from "@/src/server/services/afflictionsEnBase";
import { applyTrade } from "@/src/server/services/inventoryActions";
import { resolveCharacterActionContext, type CharacterActionContext } from "@/src/server/services/characterActions";
import { enduireALaTable, poisonAuCoupDeLaTable } from "./poisonALaTable";

const supabase = {} as never;
const moteur = {} as never;
const dague = { damageDice: "1d4", damageType: "piercing", versatileDamageDice: null, properties: ["finesse"], isRanged: false, masteryKey: null };
const cible = { id: "gob", label: "Gobelin" } as never;

function ctxEnduit(munitions: boolean) {
  const r = enduire(poisonDuSrd("poison-basic")!, { porteur: "pj", source: "pj", qui: "Mira", round: null, maintenant: 0, itemId: "dague", munitions });
  if ("refus" in r) throw new Error(r.refus);
  return { entityId: "pj", entityName: "Mira", arme: dague, activeEffects: [{ ...r.effet, instanceId: "e1" }] } as unknown as CharacterActionContext;
}

beforeEach(() => vi.clearAllMocks());

describe("V4-132 sur le modèle de V4-94 — le poison à la table", () => {
  it("enduire : la dose part du sac et l'enduit se pose sur la dague tenue", async () => {
    vi.mocked(resolveCharacterActionContext).mockResolvedValue({
      entityId: "pj", entityName: "Mira", arme: dague, sheet: { attacksPerAction: 1 },
      inventoryData: { items: [{ id: "dose", ref: { kind: "rule", key: "poison-basic" }, qty: 2 }, { id: "dague", ref: { kind: "rule", key: "dagger" }, qty: 1, equipped: true }] },
    } as never);
    const r = await enduireALaTable(supabase, { entityId: "pj", campaignId: "c", callerId: "u", callerIsGm: false, locale: "fr", doseId: "dose", armeId: "dague", moteur });
    expect(r).toMatchObject({ ok: true });
    expect(applyTrade).toHaveBeenCalledOnce();
    const poses = vi.mocked(jouerLaConsequence).mock.calls[0]![1].consequence.poser;
    expect(poses[0]).toMatchObject({ item: "item:dague", affliction: { cle: "poison-basic", famille: "enduit" } });
  });

  it("enduire refuse une arme qui n'est pas en main", async () => {
    vi.mocked(resolveCharacterActionContext).mockResolvedValue({ entityId: "pj", entityName: "Mira", sheet: { attacksPerAction: 1 }, inventoryData: { items: [{ id: "dose", ref: { kind: "rule", key: "poison-basic" }, qty: 1 }, { id: "dague", ref: { kind: "rule", key: "dagger" }, qty: 1 }] } } as never);
    expect(await enduireALaTable(supabase, { entityId: "pj", campaignId: "c", callerId: "u", callerIsGm: true, locale: "fr", doseId: "dose", armeId: "dague", moteur })).toEqual({ ok: false, reason: "no_weapon" });
    expect(applyTrade).not.toHaveBeenCalled();
  });

  it("le coup perforant avec la dague enduite : 1d4 de poison sur la cible, et la dose part", async () => {
    const r = await poisonAuCoupDeLaTable(supabase, { ctx: ctxEnduit(false), campaignId: "c", callerId: "u", callerIsGm: false, itemId: "dague", typeDeDegats: "piercing", cible, cleCible: "participant:gob", moteur });
    expect(r.effects).toHaveLength(1);
    expect(r.effects[0]).toMatchObject({ action: "deal_damage", who: "participant:gob", damage_type: "poison" });
    const montant = (r.effects[0] as { amount: number }).amount;
    expect(montant).toBeGreaterThanOrEqual(1);
    expect(montant).toBeLessThanOrEqual(4);
    expect(deleteFeatureEffect).toHaveBeenCalledWith(supabase, "e1");
  });

  it("trois projectiles enduits : un coup en use un, l'enduit reste", async () => {
    await poisonAuCoupDeLaTable(supabase, { ctx: ctxEnduit(true), campaignId: "c", callerId: "u", callerIsGm: false, itemId: "dague", typeDeDegats: "piercing", cible, cleCible: "participant:gob", moteur });
    expect(deleteFeatureEffect).not.toHaveBeenCalled();
    expect(updateFeatureEffect).toHaveBeenCalledOnce();
  });

  it("une autre arme, ou des dégâts contondants : rien, la dose reste", async () => {
    expect(await poisonAuCoupDeLaTable(supabase, { ctx: ctxEnduit(false), campaignId: "c", callerId: "u", callerIsGm: false, itemId: "masse", typeDeDegats: "piercing", cible, cleCible: "participant:gob", moteur })).toEqual({ effects: [], faits: [] });
    expect(await poisonAuCoupDeLaTable(supabase, { ctx: ctxEnduit(false), campaignId: "c", callerId: "u", callerIsGm: false, itemId: "dague", typeDeDegats: "bludgeoning", cible, cleCible: "participant:gob", moteur })).toEqual({ effects: [], faits: [] });
    expect(deleteFeatureEffect).not.toHaveBeenCalled();
  });
});
