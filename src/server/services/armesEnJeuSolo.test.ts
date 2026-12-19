import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { SceneState } from "@/src/core/rules/scene";
import type { InventoryBlockData } from "@/src/core/schemas/blocks/inventory";
import type { CharacterActionContext } from "@/src/server/services/characterActions";

vi.mock("server-only", () => ({}));

let scene: SceneState | null = null;
const ecrite = vi.fn();
vi.mock("@/src/server/repos/sceneStates", () => ({
  getSceneState: async () => scene,
  putSceneState: (_s: unknown, p: { state: SceneState }) => {
    scene = p.state;
    ecrite(p);
  },
}));
let lignes: { id: string; entity_id: string | null; pos_x: number | null; pos_y: number | null }[] = [];
vi.mock("@/src/server/repos/combats", () => ({ listCombatParticipants: async () => lignes }));
let sac: InventoryBlockData;
vi.mock("@/src/server/services/sacEcriture", () => ({
  modifierLeSac: async (_s: unknown, p: { changer: (inv: InventoryBlockData) => InventoryBlockData }) => {
    sac = p.changer(sac);
    return { ok: true };
  },
}));
vi.mock("@/src/server/services/characterActions", () => ({
  itemLabel: () => "Dague",
  armeDuPersonnage: (_ctx: unknown, id: string) =>
    id === "arc" ? { label: "Arc court", weapon: { isRanged: true, properties: ["ammunition", "two-handed"] } } : { label: "Dague", weapon: { isRanged: false, properties: ["finesse", "light", "thrown"] } },
}));

const { avecCoupAuContact, choseVisee, frapperLaChoseVisee, lancerALaTable, lancerLArmeAuSol } = await import("./armesEnJeuSolo");

const supabase = {} as SupabaseClient<Database>;
const base = { __v: 4, locationId: "tour", present: [], time: { day: 1, hour: 8, minute: 0 }, lighting: "bright", zones: {}, budgets: {}, activeCombatId: null } as unknown as SceneState;
const vide = (qty: number): InventoryBlockData => ({ __v: 1, items: [{ id: "dague", qty, ref: { kind: "rule", key: "dagger" }, equipped: true }], containers: [], currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 } });
const ctx = () => ({ entityId: "pj", entityName: "Lièvre", inventoryData: sac, ruleNameByKey: {} }) as unknown as CharacterActionContext;

describe("V4-189 — briser un objet en solo", () => {
  beforeEach(() => {
    scene = base;
    ecrite.mockReset();
  });

  it("« je frappe la porte » : sa CA vise le jet ; le coup lui retire des PV, gardés dans la scène", async () => {
    const vue = await choseVisee(supabase, { campaignId: "c", text: "je frappe la porte" });
    expect(vue?.chose.nom).toBe("porte");
    expect(vue?.profil.ac).toBe(15);
    const pv = vue!.profil.hp;
    // 6 dégâts passent tout seuil (5) : quelle que soit sa qualité tirée, la porte les encaisse.
    const r = await frapperLaChoseVisee(supabase, { campaignId: "c", callerId: "u", chose: vue!.chose, coup: [{ type: "slashing", montant: 6 }] });
    expect(r.sceneAvant).toBe(base);
    expect(Object.values(scene!.objetsDuMonde ?? {})[0]).toMatchObject({ nom: "porte", degats: Math.min(6, pv) });
    expect((await choseVisee(supabase, { campaignId: "c", text: "je frappe encore la porte" }))?.restants).toBe(Math.max(0, pv - 6));
  });

  it("un coup sous le seuil d'une porte renforcée ne lui fait rien et n'écrit rien", async () => {
    const vue = (await choseVisee(supabase, { campaignId: "c", text: "je frappe la porte" }))!;
    const renforcee = { ...vue.chose };
    const { profilDeLaChose, frapperLaChose } = await import("@/src/core/rules/chosesABriser");
    const r = frapperLaChose({ locationId: "tour", piece: null, nom: "porte", fermetures: ["lock"] }, renforcee, profilDeLaChose(renforcee, "reinforced"), [{ montant: 4 }]);
    expect(r.fait).toContain("sous son seuil de dégâts (5)");
  });

  it("« je frappe à la porte » n'est pas une attaque contre elle", async () => {
    expect(await choseVisee(supabase, { campaignId: "c", text: "je frappe à la porte" })).toBeNull();
  });
});

describe("V4-189 — l'arme lancée reste au sol", () => {
  beforeEach(() => {
    scene = { ...base, activeCombatId: "combat" } as SceneState;
    lignes = [
      { id: "l-pj", entity_id: "pj", pos_x: 1, pos_y: 1 },
      { id: "l-g", entity_id: "gob", pos_x: 6, pos_y: 1 },
    ];
  });

  it("une dague lancée tombe au sol près de la cible et n'est plus en main", async () => {
    sac = vide(1);
    const r = await lancerLArmeAuSol(supabase, { ctx: ctx(), campaignId: "c", callerId: "u", itemId: "dague", targetId: "participant:l-g" });
    expect(sac.items[0]).toMatchObject({ id: "dague", equipped: false });
    expect(scene!.auSol).toEqual([{ entityId: "pj", itemId: "dague", label: "Dague", locationId: "tour", room: null, point: { x: 6, y: 1 } }]);
    expect(r.fait).toContain("reste au sol");
  });

  it("d'une pile de dagues, une seule part ; les autres restent en main", async () => {
    sac = vide(3);
    await lancerLArmeAuSol(supabase, { ctx: ctx(), campaignId: "c", callerId: "u", itemId: "dague", targetId: "entity:gob" });
    expect(sac.items.map((i) => [i.qty, i.equipped])).toEqual([[2, true], [1, false]]);
    expect(scene!.auSol?.[0]?.point).toEqual({ x: 6, y: 1 });
  });
});

describe("V4-189 — une arme à distance au contact", () => {
  it("« je le cogne avec mon arc » devient une arme improvisée ; un tir ou une dague ne changent pas", () => {
    sac = vide(1);
    const choix = { kind: "weapon_attack", actionId: "arc", targetId: null, advantage: "normal" } as const;
    expect(avecCoupAuContact(ctx(), choix, "je le cogne avec mon arc").actionId).toBe("improvised:arc");
    expect(avecCoupAuContact(ctx(), choix, "je tire avec mon arc").actionId).toBe("arc");
    expect(avecCoupAuContact(ctx(), { ...choix, actionId: "dague" }, "je le frappe avec ma dague").actionId).toBe("dague");
  });
});

describe("V4-189 — l'arme lancée à la table", () => {
  it("elle quitte la main sans écrire la scène, et le fait dit où la reprendre", async () => {
    scene = base;
    ecrite.mockReset();
    sac = vide(1);
    const fait = await lancerALaTable(supabase, { ctx: ctx(), callerId: "u", itemId: "dague", cible: "Gobelin" });
    expect(sac.items[0]).toMatchObject({ id: "dague", equipped: false });
    expect(ecrite).not.toHaveBeenCalled();
    expect(fait).toBe("Lancer : Dague reste au sol près de Gobelin ; une fois ramassée, la rééquiper dans le sac.");
  });
});
