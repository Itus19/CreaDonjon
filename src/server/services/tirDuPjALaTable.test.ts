import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import type { CharacterActionContext } from "@/src/server/services/characterActions";

vi.mock("server-only", () => ({}));
const ecritures: { data: unknown }[] = [];
vi.mock("@/src/server/repos/blocks", () => ({
  updateBlockWithVersionCheck: async (_s: unknown, p: { data: unknown }) => {
    ecritures.push(p);
    return true;
  },
}));
let scene: unknown = null;
vi.mock("@/src/server/repos/sceneStates", () => ({
  getSceneState: async () => scene,
  putSceneState: async (_s: unknown, p: { state: unknown }) => {
    scene = p.state;
  },
}));
vi.mock("@/src/server/repos/combats", () => ({ getCombatParticipantById: async () => null }));
vi.mock("@/src/server/services/turnBudgetWrite", () => ({ lireTourDuPj: async () => null }));
vi.mock("@/src/server/services/inventoryActions", () => ({ modifierLeSac: async () => null }));
const ARC = { damageDice: "1d8", damageType: "piercing", versatileDamageDice: null, properties: ["ammunition", "heavy", "two-handed"], isRanged: true, masteryKey: null, range: { normalFt: 150, longFt: 600 } };
const DAGUE = { damageDice: "1d4", damageType: "piercing", versatileDamageDice: null, properties: ["finesse", "light", "thrown"], isRanged: false, masteryKey: null, range: { normalFt: 20, longFt: 60 } };
vi.mock("@/src/server/services/characterActions", () => ({
  itemLabel: (i: { id: string }) => ({ arc: "Arc long", f: "Flèches", d: "Dague" })[i.id] ?? "",
  armeDuPersonnage: (_c: unknown, id: string) => (id === "arc" ? { label: "Arc long", weapon: ARC } : { label: "Dague", weapon: DAGUE }),
}));

const { tirDuPjALaTable, tirerUneMunition } = await import("./tirDuPj");

const ctx = (fleches: number): CharacterActionContext =>
  ({
    entityId: "pj",
    entityName: "Lièvre",
    ruleNameByKey: { arrows: "Flèches" },
    inventoryBlockRow: { id: "b", version: 1, display: {}, visibility_level: "public", visibility_scope_id: null },
    inventoryData: {
      __v: 1,
      items: [
        { id: "arc", qty: 1, ref: { kind: "rule", key: "longbow" }, equipped: true },
        { id: "d", qty: 1, ref: { kind: "rule", key: "dagger" }, equipped: true },
        ...(fleches > 0 ? [{ id: "f", qty: fleches, ref: { kind: "rule", key: "arrows" } }] : []),
      ],
      containers: [],
      currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 },
    },
  }) as unknown as CharacterActionContext;
const ligne = (id: string, x: number, allie: boolean): CombatParticipantRow => ({ id, label: id, pos_x: x, pos_y: 0, is_ally: allie, hp_current: 7, conditions: [] }) as unknown as CombatParticipantRow;
const moi = ligne("pj", 0, true);

describe("V4-189 (esquisse A) — le tir d'un personnage à la table", () => {
  it("au-delà de la longue portée (180 m), refusé ; entre 45 et 180 m, désavantage", () => {
    const loin = ligne("chef", 200, false);
    expect(tirDuPjALaTable({ ctx: ctx(12), itemId: "arc", attaquant: moi, cible: loin, lignes: [moi, loin] })).toMatchObject({ refus: "beyond_range" });
    const moyen = ligne("g", 60, false);
    expect(tirDuPjALaTable({ ctx: ctx(12), itemId: "arc", attaquant: moi, cible: moyen, lignes: [moi, moyen] })).toMatchObject({ avantage: "disadvantage", notes: ["désavantage : longue portée"], munition: { ligne: "f", cle: "arrows" } });
  });

  it("un ennemi au contact du tireur : désavantage ; sans flèche, refusé", () => {
    const pres = ligne("g", 1, false);
    const cible = ligne("g2", 10, false);
    expect(tirDuPjALaTable({ ctx: ctx(12), itemId: "arc", attaquant: moi, cible, lignes: [moi, pres, cible] })).toMatchObject({ avantage: "disadvantage", notes: ["désavantage : un ennemi au contact"] });
    expect(tirDuPjALaTable({ ctx: ctx(0), itemId: "arc", attaquant: moi, cible, lignes: [moi, cible] })).toMatchObject({ refus: "no_ammunition" });
  });

  it("une dague à 3 m est lancée ; au contact, ce n'est pas un tir", () => {
    const a3 = ligne("g", 3, false);
    expect(tirDuPjALaTable({ ctx: ctx(0), itemId: "d", attaquant: moi, cible: a3, lignes: [moi, a3] })).toMatchObject({ lancee: true, notes: ["lancée"] });
    const contact = ligne("g", 1.5, false);
    expect(tirDuPjALaTable({ ctx: ctx(0), itemId: "d", attaquant: moi, cible: contact, lignes: [moi, contact] })).toBeNull();
  });

  it("une flèche quitte le sac au tir", async () => {
    const r = await tirerUneMunition({} as SupabaseClient<Database>, { ctx: ctx(12), campaignId: "c", callerId: "u", munition: { ligne: "f", cle: "arrows", label: "Flèches" } });
    expect(r.fait).toBe("Une munition tirée (Flèches) : il en reste 11.");
    expect((ecritures.at(-1)?.data as { items: { id: string; qty: number }[] }).items.find((i) => i.id === "f")?.qty).toBe(11);
  });

  it("à la table, la scène retient la flèche tirée même sans combat suivi par la scène (la moitié reviendra)", async () => {
    scene = { __v: 4, locationId: "l", present: [], time: { day: 1, hour: 8, minute: 0 }, lighting: "bright", activeCombatId: null, recentEvents: [], budgets: {}, sketches: [], weather: null };
    await tirerUneMunition({} as SupabaseClient<Database>, { ctx: ctx(12), campaignId: "c", callerId: "u", munition: { ligne: "f", cle: "arrows", label: "Flèches" }, enCombat: true });
    expect((scene as { munitionsTirees?: unknown }).munitionsTirees).toEqual({ pj: { f: { cle: "arrows", nombre: 1, label: "Flèches" } } });
    scene = null;
  });
});
