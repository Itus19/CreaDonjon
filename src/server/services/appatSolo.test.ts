import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";

vi.mock("server-only", () => ({}));
let de = 10;
const ouvertures: { surpris: boolean; creaturesSurprises?: boolean; creatures: string[]; places?: Record<string, { x: number; y: number }> }[] = [];
let scene: unknown = null;
const salle = {
  width: 10, depth: 8, exits: [], unplaced: [],
  furniture: [{ id: "t", landmark: "une pile de tonneaux", x: 4, y: 4, w: 1.5, d: 1, blocksSight: true, cover: "half", glyph: { char: "o", ink: "#000", ground: "#fff" } }],
};
let ecrites = 0;
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => scene, putSceneState: async (_s: unknown, p: { state: unknown }) => { ecrites++; scene = p.state; } }));
vi.mock("@/src/server/services/scenePlan", () => ({
  positionDuPj: (s: { positions?: { at: Record<string, { x: number; y: number }> } }, id: string) => s.positions?.at[id] ?? null,
  planDeLaPiece: async () => ({ plan: salle }),
  // Entré dans la pièce : posé à la porte.
  positionsAJour: (s: Record<string, unknown>, _lu: unknown, pcId: string) => ({ scene: { ...s, positions: { locationId: "l", room: "Cuisine", at: { [pcId]: { x: 4.75, y: 3.25 } } } }, entry: "@lieu" }),
}));
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: () => de - 1 } }));
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypeForEntities: async () => [{ entity_id: "brute", data: { __v: 1, size: "Medium", creature_type: "Humanoid", ac: { value: 12 }, hp: { value: 9 }, speed: "9 m", abilities: { str: 15, dex: 8, con: 11, int: 7, wis: 10, cha: 8 }, traits: [], actions: [], reactions: [], legendary_actions: [] } }, { entity_id: "mage", data: { __v: 1, size: "Medium", creature_type: "Humanoid", ac: { value: 12 }, hp: { value: 9 }, speed: "9 m", abilities: { str: 9, dex: 14, con: 11, int: 17, wis: 12, cha: 11 }, skills: { Stealth: 4 }, traits: [], actions: [], reactions: [], legendary_actions: [] } }],
}));
vi.mock("@/src/server/repos/entities", () => ({ listEntitiesByIds: async () => [{ id: "mage", name: "La mage" }, { id: "brute", name: "La brute" }] }));
vi.mock("@/src/server/services/embuscade", () => ({
  ouvrirLeCombat: async (_s: unknown, p: { surpris: boolean; creatures: string[]; places?: Record<string, { x: number; y: number }> }) => {
    ouvertures.push(p);
    return { faits: ["Le combat commence."], combat: true };
  },
}));

const { lAppatSeReferme } = await import("./appatSolo");
const supabase = {} as SupabaseClient<Database>;
const params = { campaignId: "c", callerId: "u", pcEntityId: "pj", locale: "fr" as const, lanceurId: "mage", perceptionPassive: 13 };

describe("V4-198 — l'appât se referme sur le personnage", () => {
  it("sa Discrétion (d20 + 4) au-dessus de la Perception passive : le personnage est surpris", async () => {
    de = 10; // 14 contre 13
    const r = await lAppatSeReferme(supabase, params);
    expect(ouvertures.at(-1)).toMatchObject({ surpris: true, creatures: ["mage"] });
    expect(r.faits[0]).toBe("La mage surgit de sa cachette : la voix était un piège.");
    expect(r.combat).toBe(true);
  });
  it("égale ou en dessous : le personnage la repère, sans surprise", async () => {
    de = 9; // 13 contre 13
    const r = await lAppatSeReferme(supabase, params);
    expect(ouvertures.at(-1)).toMatchObject({ surpris: false });
    expect(r.faits[0]).toBe("Le personnage repère La mage, qui l'attendait à couvert : la voix était un piège.");
  });

  it("sur le plan, il surgit au contact du personnage, de derrière un meuble", async () => {
    de = 10;
    scene = { positions: { locationId: "l", room: null, at: { pj: { x: 4.75, y: 3.25 }, mage: { x: 9, y: 7 } } } };
    const r = await lAppatSeReferme(supabase, params);
    const places = ouvertures.at(-1)!.places!;
    expect(places.pj).toEqual({ x: 4.75, y: 3.25 });
    expect(Math.hypot(places.mage!.x - 4.75, places.mage!.y - 3.25)).toBeLessThanOrEqual(1.5);
    expect(r.faits[0]).toBe("La mage surgit de derrière une pile de tonneaux : la voix était un piège.");
    de = 9;
    expect((await lAppatSeReferme(supabase, params)).faits[0]).toBe("Le personnage repère La mage, qui l'attendait à couvert derrière une pile de tonneaux : la voix était un piège.");
    scene = null;
  });

  it("entré dans la pièce voisine d'où venait la voix : posé à la porte, la scène écrite une fois, puis l'embuscade", async () => {
    de = 10;
    ecrites = 0;
    scene = { positions: { locationId: "l", room: null, at: {} } };
    const r = await lAppatSeReferme(supabase, params);
    expect(ecrites).toBe(1);
    expect(ouvertures.at(-1)!.places!.pj).toEqual({ x: 4.75, y: 3.25 });
    expect(r.faits[0]).toContain("de derrière une pile de tonneaux");
    scene = null;
  });

  it("ses complices se joignent : chacun sa Discrétion, surpris seulement si aucun ne se trahit ; chacun au contact", async () => {
    de = 15; // mage 19, brute 14 (Dex 8 : -1) contre 13 : surpris
    scene = { positions: { locationId: "l", room: null, at: { pj: { x: 4.75, y: 3.25 } } } };
    let r = await lAppatSeReferme(supabase, { ...params, complices: ["brute"] });
    expect(ouvertures.at(-1)).toMatchObject({ surpris: true, creatures: ["mage", "brute"] });
    const places = ouvertures.at(-1)!.places!;
    expect(Math.hypot(places.brute!.x - 4.75, places.brute!.y - 3.25)).toBeLessThanOrEqual(1.5);
    expect(places.brute).not.toEqual(places.mage);
    expect(r.faits[0]).toBe("La mage, La brute surgissent de derrière une pile de tonneaux : la voix était un piège.");
    de = 14; // brute 13 : elle se trahit
    r = await lAppatSeReferme(supabase, { ...params, complices: ["brute"] });
    expect(ouvertures.at(-1)).toMatchObject({ surpris: false });
    expect(r.faits[0]).toContain("Le personnage repère La mage, La brute, qui l'attendaient à couvert");
    scene = null;
  });

  it("le piège déjoué : aucun jet, le personnage n'est pas surpris, ce sont eux qui le sont", async () => {
    de = 20;
    scene = { positions: { locationId: "l", room: null, at: { pj: { x: 4.75, y: 3.25 } } } };
    const r = await lAppatSeReferme(supabase, { ...params, complices: ["brute"], dejoue: true });
    expect(ouvertures.at(-1)).toMatchObject({ surpris: false, creaturesSurprises: true, creatures: ["mage", "brute"] });
    expect(r.faits[0]).toBe("La mage, La brute, à couvert derrière une pile de tonneaux, n'ont pas le temps de réagir : le personnage savait le piège.");
    scene = null;
  });
});
