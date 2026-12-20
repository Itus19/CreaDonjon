import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { SceneState } from "@/src/core/rules/scene";
import { coverBetween } from "@/src/core/rules/planCover";

/**
 * V3.2-127 — L'abri de la cible d'une attaque, mesuré sur le plan de la pièce.
 * La base est simulée : on vérifie d'où viennent les positions (scène avant
 * le combat, participants pendant) et ce qui se passe quand elles manquent.
 */

vi.mock("server-only", () => ({}));
let scene: SceneState | null = null;
let blocs: { block_type: string; data: unknown; display_order: number }[] = [];
let participants: { id: string; entity_id: string | null; pos_x: number | null; pos_y: number | null; hp_current?: number | null; label?: string; conditions?: string[] }[] = [];
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => scene }));
vi.mock("@/src/server/repos/blocks", () => ({ listBlocksByTypesForEntities: async () => blocs }));
vi.mock("@/src/server/repos/combats", () => ({ listCombatParticipants: async () => participants }));
vi.mock("@/src/server/repos/entities", () => ({ listEntitiesByIds: async () => [{ id: "taverne", name: "Auberge du Sanglier" }] }));

const { abriDeLaCible, murQuiArreteLeSortSolo, planDepuisBlocs } = await import("./scenePlan");
const supabase = {} as SupabaseClient<Database>;

const base = { locationId: "taverne", lighting: "bright", activeCombatId: null } as unknown as SceneState;
/** Un mur de tonneaux (abri total) en travers de la pièce, ajouté par une retouche. */
function avecMur(): { width: number; depth: number } {
  const { plan } = planDepuisBlocs([], base);
  blocs = [
    {
      block_type: "space_plan",
      display_order: 0,
      data: { __v: 1, spaces: { "@lieu": [{ kind: "add", id: "mur", landmark: "un mur de tonneaux", x: 0, y: plan.depth / 2 - 0.25, w: plan.width, d: 0.5, cover: "total" }] } },
    },
  ];
  return plan;
}

beforeEach(() => {
  blocs = [];
  participants = [];
});

describe("abriDeLaCible (V3.2-127)", () => {
  it("avant le combat, les positions de la scène ; un mur total interdit de viser", async () => {
    const { width, depth } = avecMur();
    scene = { ...base, positions: { locationId: "taverne", room: null, at: { pj: { x: width / 2, y: 0.1 }, garde: { x: width / 2, y: depth - 0.1 } } } } as SceneState;
    expect(await abriDeLaCible(supabase, { campaignId: "c", actorEntityId: "pj", targetId: "entity:garde" })).toEqual({ level: "total", bonus: null });
  });

  it("en combat, les positions des participants", async () => {
    const { width, depth } = avecMur();
    scene = { ...base, activeCombatId: "combat-1" } as SceneState;
    participants = [
      { id: "p-pj", entity_id: "pj", pos_x: width / 2, pos_y: 0.1 },
      { id: "p-garde", entity_id: "garde", pos_x: width / 2, pos_y: depth - 0.1 },
    ];
    expect(await abriDeLaCible(supabase, { campaignId: "c", actorEntityId: "pj", targetId: "participant:p-garde" })).toEqual({ level: "total", bonus: null });
  });

  it("sans position, rien n'est mesuré : l'attaque se joue comme sans plan", async () => {
    scene = { ...base } as SceneState;
    expect(await abriDeLaCible(supabase, { campaignId: "c", actorEntityId: "pj", targetId: "entity:garde" })).toBeNull();
    scene = { ...base, activeCombatId: "combat-1" } as SceneState;
    participants = [{ id: "p-pj", entity_id: "pj", pos_x: null, pos_y: null }];
    expect(await abriDeLaCible(supabase, { campaignId: "c", actorEntityId: "pj", targetId: "participant:p-garde" })).toBeNull();
  });

  it("V4-188 : sans plan, une cible derrière le comptoir de l'auberge, pas au contact, a un abri partiel", async () => {
    blocs = [{ block_type: "rooms", display_order: 0, data: { __v: 1, rooms: [{ id: "salle-commune", name: "Salle commune", description: "", features: ["le comptoir"] }] } }];
    const present = (zone: string) => [{ entityId: "garde", zone }];
    scene = { ...base, activeCombatId: "combat-1", room: { locationId: "taverne", name: "Salle commune" }, present: present("near") } as unknown as SceneState;
    participants = [
      { id: "p-pj", entity_id: "pj", pos_x: null, pos_y: null },
      { id: "p-garde", entity_id: "garde", pos_x: null, pos_y: null },
    ];
    expect(await abriDeLaCible(supabase, { campaignId: "c", actorEntityId: "pj", targetId: "participant:p-garde" })).toEqual({ level: "half", bonus: 2, source: "le comptoir" });
    // Au contact : le comptoir n'abrite pas.
    scene = { ...scene, present: present("engaged") } as unknown as SceneState;
    expect(await abriDeLaCible(supabase, { campaignId: "c", actorEntityId: "pj", targetId: "participant:p-garde" })).toBeNull();
  });

  it("une créature debout sur la ligne donne un demi-abri ; à terre, plus rien", async () => {
    const { plan } = planDepuisBlocs([], base);
    // Une ligne dégagée de tout meuble, d'un bord à l'autre de la pièce.
    let y = 0.25;
    while (coverBetween(plan, { x: 0.25, y }, { x: plan.width - 0.25, y }) !== "none") y += 0.25;
    scene = { ...base, activeCombatId: "combat-1" } as SceneState;
    const ligne = (hp: number | null) => [
      { id: "p-pj", entity_id: "pj", pos_x: 0.25, pos_y: y },
      { id: "p-garde", entity_id: "garde", pos_x: plan.width - 0.25, pos_y: y },
      { id: "p-ivrogne", entity_id: "ivrogne", pos_x: plan.width / 2, pos_y: y, hp_current: hp },
    ];
    participants = ligne(4);
    expect(await abriDeLaCible(supabase, { campaignId: "c", actorEntityId: "pj", targetId: "participant:p-garde" })).toEqual({ level: "half", bonus: 2 });
    participants = ligne(0);
    expect(await abriDeLaCible(supabase, { campaignId: "c", actorEntityId: "pj", targetId: "participant:p-garde" })).toEqual({ level: "none", bonus: 0 });
  });
});

describe("murQuiArreteLeSortSolo (V4-184 : l'engloutissement)", () => {
  it("une cible engloutie par un autre ne se vise pas d'un sort, même sans positions ; celle qui l'a engloutie, si", async () => {
    scene = { ...base, activeCombatId: "combat-1" } as SceneState;
    participants = [
      { id: "p-pj", entity_id: "pj", pos_x: null, pos_y: null, label: "Ysolde", conditions: [] },
      { id: "p-garde", entity_id: "garde", pos_x: null, pos_y: null, label: "le garde", conditions: ["englouti_par:p-ver"] },
      { id: "p-ver", entity_id: "ver", pos_x: null, pos_y: null, label: "le ver", conditions: [] },
    ];
    expect(await murQuiArreteLeSortSolo(supabase, { campaignId: "c", actorEntityId: "pj", targetId: "participant:p-garde" })).toBe("le garde");
    expect(await murQuiArreteLeSortSolo(supabase, { campaignId: "c", actorEntityId: "pj", targetId: "participant:p-ver" })).toBeNull();
  });
});
