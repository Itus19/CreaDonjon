import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { SceneState } from "@/src/core/rules/scene";
import type { SpacePlan } from "@/src/core/worldgen/spacePlan";

/**
 * V3.2-127 — En combat, le personnage se déplace sur le plan : sa ligne de
 * combat bouge, pas plus loin que sa vitesse, et les zones des présents sont
 * relues depuis sa place. La base est simulée.
 */

vi.mock("server-only", () => ({}));
type Ligne = { id: string; entity_id: string | null; label: string; pos_x: number | null; pos_y: number | null; initiative: number | null; display_order: number; turn_usage: unknown };
let participants: Ligne[] = [];
const ecrits: { id: string; position: unknown; turnUsage: unknown }[] = [];
vi.mock("@/src/server/repos/combats", () => ({
  getCombatById: async () => ({ id: "combat-1", round: 2, turn_index: 0 }),
  listCombatParticipants: async () => participants,
  updateCombatParticipant: async (_s: unknown, id: string, patch: { position: unknown; turnUsage: unknown }) => {
    ecrits.push({ id, position: patch.position, turnUsage: patch.turnUsage });
    return null;
  },
}));

const { placerDansLePlan } = await import("./scenePlan");
type PlanDuLieu = NonNullable<Parameters<typeof placerDansLePlan>[2]["lu"]>;
const supabase = {} as SupabaseClient<Database>;

const glyph = { char: "#", ink: "#8a7f6e", ground: "#1c1a17" };
/** Une salle de 20 × 6 m, un comptoir au fond à droite. */
const plan: SpacePlan = {
  width: 20,
  depth: 6,
  exits: [{ to: "dehors", side: "south", at: 1, width: 1.5 }],
  furniture: [{ id: "le-comptoir-1", landmark: "le comptoir", x: 16, y: 0, w: 3, d: 1, blocksSight: false, cover: "half", glyph }],
  unplaced: [],
};
const lu: PlanDuLieu = { plan, ignored: [], rooms: [], spaceKey: "@lieu", spaces: ["@lieu"], exposure: "indoor", seed: 1, marks: [] };
const scene = {
  locationId: "taverne",
  activeCombatId: "combat-1",
  present: [{ entityId: "garde", zone: "far" }],
  positions: { locationId: "taverne", room: null, at: { pj: { x: 1, y: 3 } } },
} as unknown as SceneState;

beforeEach(() => {
  ecrits.length = 0;
  participants = [
    { id: "p-pj", entity_id: "pj", label: "Ysolde", pos_x: 1, pos_y: 3, initiative: 15, display_order: 0, turn_usage: {} },
    { id: "p-garde", entity_id: "garde", label: "Garin", pos_x: 6, pos_y: 3, initiative: 10, display_order: 1, turn_usage: {} },
  ];
});

describe("le personnage se déplace en combat (V3.2-127)", () => {
  it("vers un présent à portée : au contact, et sa zone devient « engagé »", async () => {
    const r = await placerDansLePlan(supabase, scene, { pcId: "pj", text: "je rejoins Garin", lu, vitesse: 9 });
    expect(ecrits).toHaveLength(1);
    expect(ecrits[0]!.id).toBe("p-pj");
    expect(r.scene.present[0]!.zone).toBe("engaged");
    expect(r.faits[0]).toContain("se déplace près");
    // Les positions de la scène restent celles de l'ouverture du combat.
    expect(r.scene.positions).toEqual(scene.positions);
  });

  it("trop loin : il fait le chemin que sa vitesse permet, et le fil le dit", async () => {
    const r = await placerDansLePlan(supabase, scene, { pcId: "pj", text: "je m'approche du comptoir", lu, vitesse: 9 });
    const pos = ecrits[0]!.position as { x: number; y: number };
    expect(Math.hypot(pos.x - 1, pos.y - 3)).toBeLessThanOrEqual(9);
    expect(r.faits[0]).toContain("ne le mène pas plus loin");
  });

  it("sans verbe de déplacement, rien n'est lu ni écrit", async () => {
    const r = await placerDansLePlan(supabase, scene, { pcId: "pj", text: "j'attaque Garin", lu, vitesse: 9 });
    expect(ecrits).toEqual([]);
    expect(r.faits).toEqual([]);
  });

  it("le personnage pas posé dans le combat : rien", async () => {
    participants[0] = { ...participants[0]!, pos_x: null, pos_y: null };
    await placerDansLePlan(supabase, scene, { pcId: "pj", text: "je rejoins Garin", lu, vitesse: 9 });
    expect(ecrits).toEqual([]);
  });

  it("le mouvement du round est compté : ce qui a déjà été parcouru ne revient pas avant le round suivant", async () => {
    // Le personnage est premier dans l'ordre ; son tour de ce round-ci est daté « 2:0 ». Il a déjà fait 8 m.
    participants[0] = { ...participants[0]!, turn_usage: { reaction_at: null, once: {}, budget: { at: "2:0", action: 1, bonus: 1, attacks: 0, extraNotMagic: 0, moved: 8 } } };
    await placerDansLePlan(supabase, scene, { pcId: "pj", text: "je m'approche du comptoir", lu, vitesse: 9 });
    const pos = ecrits[0]!.position as { x: number; y: number };
    expect(Math.hypot(pos.x - 1, pos.y - 3)).toBeLessThanOrEqual(1 + 1e-9);
    expect((ecrits[0]!.turnUsage as { budget: { moved: number } }).budget.moved).toBeLessThanOrEqual(9);

    // Tout parcouru : plus rien ne bouge, et le fil le dit.
    ecrits.length = 0;
    participants[0] = { ...participants[0]!, turn_usage: { reaction_at: null, once: {}, budget: { at: "2:0", action: 1, bonus: 1, attacks: 0, extraNotMagic: 0, moved: 9 } } };
    const r = await placerDansLePlan(supabase, scene, { pcId: "pj", text: "je m'approche du comptoir", lu, vitesse: 9 });
    expect(ecrits).toEqual([]);
    expect(r.faits[0]).toContain("déjà fait tout son mouvement");
  });

  it("un budget d'un round passé ne compte plus", async () => {
    participants[0] = { ...participants[0]!, turn_usage: { reaction_at: null, once: {}, budget: { at: "1:0", action: 0, bonus: 1, attacks: 0, extraNotMagic: 0, moved: 9 } } };
    await placerDansLePlan(supabase, scene, { pcId: "pj", text: "je rejoins Garin", lu, vitesse: 9 });
    expect(ecrits).toHaveLength(1);
  });
});
