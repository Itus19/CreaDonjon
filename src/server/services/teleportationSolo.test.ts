import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { SceneState } from "@/src/core/rules/scene";
import type { SpacePlan } from "@/src/core/worldgen/spacePlan";
import type { CharacterActionContext } from "@/src/server/services/characterActions";

/**
 * V4-113 (C12) — la téléportation du personnage solo, par la phrase. Le tour,
 * le plan et l'activation sont simulés : on vérifie la place que le moteur
 * choisit (près de la personne nommée, loin des menaces), et, sans plan, les
 * zones vis-à-vis du personnage.
 */

vi.mock("server-only", () => ({}));

type Ligne = { id: string; entity_id: string; label: string; is_ally: boolean; hp_current: number; pos_x: number | null; pos_y: number | null };
let lignes: Ligne[] = [];
let plan: SpacePlan | null = null;
const activations: { destination?: { x: number; y: number } }[] = [];

vi.mock("@/src/server/services/turnBudgetWrite", () => ({
  lireTourDuPj: async () => ({ combatId: "c1", ligne: lignes[0], lignes, usage: {}, budget: { stamp: "r1" }, stamp: "r1" }),
}));
vi.mock("@/src/core/rules/tourSolo", () => ({ suiteDuTour: () => false }));
vi.mock("@/src/server/services/permissions", () => ({ isWorldAdmin: async () => true }));
vi.mock("@/src/server/services/featureActivation", () => ({
  activateFeature: async (_s: unknown, p: { destination?: { x: number; y: number } }) => {
    activations.push(p);
    return { ok: true, changes: [], applied: [], used: {}, overBudget: false, targets: [] };
  },
}));
vi.mock("@/src/server/services/scenePlan", async () => {
  const vrai = await vi.importActual<typeof import("./scenePlan")>("./scenePlan");
  return { positionsDuCombat: vrai.positionsDuCombat, zonesDepuis: vrai.zonesDepuis, planDeLaPiece: async () => (plan ? { plan } : null) };
});

const { teleportationSolo } = await import("./teleportationSolo");

const supabase = {} as SupabaseClient<Database>;
const ctx = (avecFaveur = true) => ({ entityId: "pj", worldId: "w", sheet: { features: avecFaveur ? [{ key: "boon-of-dimensional-travel" }] : [] } }) as unknown as CharacterActionContext;
const scene = (zones: Record<string, "engaged" | "near" | "far">) => ({ locationId: "l", present: Object.entries(zones).map(([entityId, zone]) => ({ entityId, zone })) }) as unknown as SceneState;
const jouer = (text: string, s: SceneState, c = ctx()) => teleportationSolo(supabase, { ctx: c, campaignId: "camp", callerId: "u", locale: "fr", text, scene: s });

beforeEach(() => {
  activations.length = 0;
  plan = null;
  lignes = [
    { id: "lpj", entity_id: "pj", label: "Ilse", is_ally: true, hp_current: 20, pos_x: null, pos_y: null },
    { id: "lg", entity_id: "garde", label: "Garde du pont", is_ally: false, hp_current: 10, pos_x: null, pos_y: null },
    { id: "ly", entity_id: "ysolde", label: "Ysolde", is_ally: true, hp_current: 10, pos_x: null, pos_y: null },
  ];
});

describe("V4-113 — se téléporter en solo par la phrase", () => {
  it("rien sans l'aptitude ou sans la phrase", async () => {
    expect(await jouer("je me téléporte loin", scene({}), ctx(false))).toBeNull();
    expect(await jouer("j'attaque le garde", scene({ garde: "engaged" }))).toBeNull();
    expect(activations).toEqual([]);
  });

  it("sans plan : loin des menaces, le garde au contact passe à proche ; aucune destination envoyée", async () => {
    const r = await jouer("je me téléporte loin d'eux", scene({ garde: "engaged", ysolde: "near" }));
    expect(activations).toEqual([expect.not.objectContaining({ destination: expect.anything() })]);
    expect(r?.zones).toMatchObject({ garde: "near" });
    expect(r?.fait).toMatch(/loin de ses adversaires/);
  });

  it("sur le plan : près d'Ysolde, la place choisie est à son contact et à 9 m au plus", async () => {
    plan = { width: 20, depth: 10, exits: [], furniture: [], unplaced: [] };
    lignes[0] = { ...lignes[0]!, pos_x: 1, pos_y: 5 };
    lignes[1] = { ...lignes[1]!, pos_x: 2, pos_y: 5 };
    lignes[2] = { ...lignes[2]!, pos_x: 8, pos_y: 5 };
    const r = await jouer("je me téléporte près d'Ysolde", scene({ garde: "engaged", ysolde: "near" }));
    const d = activations[0]?.destination;
    expect(d).toBeDefined();
    expect(Math.hypot(d!.x - 8, d!.y - 5)).toBeLessThan(3);
    expect(Math.hypot(d!.x - 1, d!.y - 5)).toBeLessThanOrEqual(9);
    expect(r?.zones).toMatchObject({ ysolde: "engaged" });
    expect(r?.fait).toMatch(/près d(e |')Ysolde/);
  });
});
