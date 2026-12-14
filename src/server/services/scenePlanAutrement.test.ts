import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { SceneState } from "@/src/core/rules/scene";
import type { SpacePlan } from "@/src/core/worldgen/spacePlan";

/**
 * V4-91 — En combat, le personnage grimpe, nage, saute sur le plan : chaque
 * allure a son coût, le saut va en ligne droite et se paie sur le mouvement,
 * retomber en terrain difficile demande un test d'Acrobaties. La base est simulée.
 */

vi.mock("server-only", () => ({}));
type Ligne = { id: string; entity_id: string | null; label: string; pos_x: number | null; pos_y: number | null; initiative: number | null; display_order: number; turn_usage: unknown; conditions: string[]; is_ally: boolean };
let participants: Ligne[] = [];
const ecrits: { id: string; position: unknown; turnUsage: unknown }[] = [];
const patches: { participantId: string; patch: { conditions?: string[] } }[] = [];
let solDifficile = false;
let verdict: "success" | "fail" = "success";
const jets: { skill: string; dc: number | null }[] = [];

vi.mock("@/src/server/repos/combats", () => ({
  getCombatById: async () => ({ id: "combat-1", round: 2, turn_index: 0 }),
  listCombatParticipants: async () => participants,
  updateCombatParticipant: async (_s: unknown, id: string, patch: { position: unknown; turnUsage: unknown }) => {
    ecrits.push({ id, position: patch.position, turnUsage: patch.turnUsage });
    return null;
  },
}));
vi.mock("@/src/server/services/combats", () => ({
  orderParticipants: (rows: Ligne[]) => rows,
  patchCombatParticipant: async (_s: unknown, p: { participantId: string; patch: { conditions?: string[] } }) => {
    patches.push(p);
    return null;
  },
}));
vi.mock("@/src/server/services/definitionsDEtats", () => ({ definitionsDEtatsDeLaCampagne: async () => undefined }));
vi.mock("@/src/server/services/opportunite", () => ({ opportunitesContreLePj: async () => [], pretsContreLePj: async () => ({ faits: [], declenches: [] }), poursuitesContreLePj: async () => ({ faits: [], places: {} }) }));
vi.mock("@/src/server/services/peurEtApproche", () => ({ approcheDeSaPeur: async () => [] }));
vi.mock("@/src/server/services/combatAuras", () => ({ immunitesDesLignesAvecEtats: async () => ({}) }));
vi.mock("@/src/server/services/etatsPosesAvecSource", () => ({ empoignadesTenues: async () => [] }));
vi.mock("@/src/server/services/checkRolls", () => ({
  rollSkillCheck: async (_s: unknown, p: { skill: string; dc: number | null }) => {
    jets.push({ skill: p.skill, dc: p.dc });
    return { ok: true, roll: { verdict, total: verdict === "success" ? 14 : 6, rollWindowId: null } };
  },
}));
vi.mock("@/src/server/services/deplacementSolo", async () => {
  const { terrainPourLePas } = await import("@/src/core/rules/deplacement");
  return {
    solDifficileDuLieu: async () => solDifficile,
    terrainDuPjEnCombat: async (_s: unknown, p: { allure: import("@/src/core/rules/deplacement").Allure; lieuDifficile: boolean }) =>
      terrainPourLePas({ allure: p.allure, soi: "medium", autres: [], lieuDifficile: p.lieuDifficile }),
  };
});

const { placerDansLePlan } = await import("./scenePlan");
type PlanDuLieu = NonNullable<Parameters<typeof placerDansLePlan>[2]["lu"]>;
const supabase = {} as SupabaseClient<Database>;

const glyph = { char: "#", ink: "#8a7f6e", ground: "#1c1a17" };
/** Une salle de 20 × 6 m : une haie (hauteur inconnue) d'un mètre de large en travers, au milieu ; un comptoir au fond. */
const plan: SpacePlan = {
  width: 20,
  depth: 6,
  exits: [],
  furniture: [
    { id: "une-haie-1", landmark: "une haie", x: 3, y: 0, w: 1, d: 6, blocksSight: false, cover: "half", glyph },
    { id: "le-comptoir-1", landmark: "le comptoir", x: 16, y: 0, w: 3, d: 1, blocksSight: false, cover: "half", glyph },
  ],
  unplaced: [],
};
const lu: PlanDuLieu = { plan, ignored: [], rooms: [], spaceKey: "@lieu", spaces: ["@lieu"], exposure: "indoor", seed: 1, marks: [] };
const scene = {
  locationId: "taverne",
  activeCombatId: "combat-1",
  present: [{ entityId: "garde", zone: "far" }],
  positions: { locationId: "taverne", room: null, at: { pj: { x: 2.25, y: 3.25 } } },
} as unknown as SceneState;
const opportunite = { campaignId: "c", callerId: "u", locale: "fr" as const };
// Force 14 : 14 pieds avec élan (4,2 m), la moitié sans.
const autrement = { vitesses: {}, saut: { long: 14, high: 5 }, worldId: "w" };

beforeEach(() => {
  ecrits.length = 0;
  patches.length = 0;
  jets.length = 0;
  solDifficile = false;
  verdict = "success";
  participants = [
    { id: "p-pj", entity_id: "pj", label: "Ysolde", pos_x: 2.25, pos_y: 3.25, initiative: 15, display_order: 0, turn_usage: {}, conditions: [], is_ally: true },
    { id: "p-garde", entity_id: "garde", label: "Garin", pos_x: 12.25, pos_y: 5.25, initiative: 10, display_order: 1, turn_usage: {}, conditions: [], is_ally: false },
  ];
});

const moved = () => (ecrits[0]!.turnUsage as { budget: { moved: number } }).budget.moved;

describe("V4-91 — grimper, nager sur le plan", () => {
  it("il grimpe : 9 m de vitesse le mènent à 4,5 m, et tout son mouvement y passe", async () => {
    participants[0] = { ...participants[0]!, pos_x: 5.25 };
    const r = await placerDansLePlan(supabase, scene, { pcId: "pj", text: "je grimpe vers le comptoir", lu, vitesse: 9, opportunite, autrement });
    const pos = ecrits[0]!.position as { x: number; y: number };
    expect(Math.hypot(pos.x - 5.25, pos.y - 3.25)).toBeLessThanOrEqual(4.5 + 1e-9);
    expect(moved()).toBeLessThanOrEqual(9);
    expect(moved()).toBeGreaterThan(8);
    expect(r.faits[0]).toMatch(/grimpe vers le comptoir .*m de mouvement/);
  });

  it("avec une vitesse d'escalade de 9 m, il grimpe ses 9 m", async () => {
    participants[0] = { ...participants[0]!, pos_x: 5.25 };
    await placerDansLePlan(supabase, scene, { pcId: "pj", text: "je grimpe vers le comptoir", lu, vitesse: 9, opportunite, autrement: { ...autrement, vitesses: { climb: 9 } } });
    const pos = ecrits[0]!.position as { x: number; y: number };
    expect(Math.hypot(pos.x - 5.25, pos.y - 3.25)).toBeGreaterThan(8);
  });

  it("dans un marais, à pied : chaque mètre en coûte deux", async () => {
    solDifficile = true;
    participants[0] = { ...participants[0]!, pos_x: 5.25 };
    await placerDansLePlan(supabase, scene, { pcId: "pj", text: "je m'approche du comptoir", lu, vitesse: 9, opportunite, autrement });
    const pos = ecrits[0]!.position as { x: number; y: number };
    expect(Math.hypot(pos.x - 5.25, pos.y - 3.25)).toBeLessThanOrEqual(4.5 + 1e-9);
  });
});

describe("V4-91 — sauter sur le plan", () => {
  it("par-dessus la table, sans élan : 2,1 m au plus, en ligne droite, payés sur le mouvement", async () => {
    const r = await placerDansLePlan(supabase, scene, { pcId: "pj", text: "je saute par-dessus la haie", lu, vitesse: 9, opportunite, autrement });
    const pos = ecrits[0]!.position as { x: number; y: number };
    expect(pos.x).toBeGreaterThan(4);
    expect(Math.hypot(pos.x - 2.25, pos.y - 3.25)).toBeLessThanOrEqual(2.1 + 1e-9);
    expect(moved()).toBeCloseTo(Math.hypot(pos.x - 2.25, pos.y - 3.25), 1);
    expect(r.faits[0]).toContain("saute par-dessus une haie, sans élan");
    expect(jets).toEqual([]);
  });

  it("trop loin sans élan : il ne part pas ; en prenant son élan, il saute (3 m d'élan payés en plus)", async () => {
    participants[0] = { ...participants[0]!, pos_x: 5.75 };
    const court = await placerDansLePlan(supabase, scene, { pcId: "pj", text: "je saute par-dessus la haie", lu, vitesse: 9, opportunite, autrement });
    expect(ecrits).toEqual([]);
    expect(court.faits[0]).toContain("trop court");
    const long = await placerDansLePlan(supabase, scene, { pcId: "pj", text: "je prends mon élan et je saute par-dessus la haie", lu, vitesse: 9, opportunite, autrement });
    const pos = ecrits[0]!.position as { x: number; y: number };
    expect(pos.x).toBeLessThan(3);
    expect(moved()).toBeCloseTo(3 + Math.hypot(pos.x - 5.75, pos.y - 3.25), 1);
    expect(long.faits[0]).toContain("avec élan");
  });

  it("retomber en terrain difficile : Acrobaties DD 10 ; raté, il est À terre", async () => {
    solDifficile = true;
    verdict = "fail";
    const r = await placerDansLePlan(supabase, scene, { pcId: "pj", text: "je saute par-dessus la haie", lu, vitesse: 9, opportunite, autrement });
    expect(jets).toEqual([{ skill: "acrobatics", dc: 10 }]);
    expect(patches[0]!.patch.conditions).toContain("prone");
    expect(r.faits.join(" ")).toContain("À terre");
  });

  it("à terre, il ne saute pas", async () => {
    participants[0] = { ...participants[0]!, conditions: ["prone"] };
    const r = await placerDansLePlan(supabase, scene, { pcId: "pj", text: "je saute par-dessus la haie", lu, vitesse: 9, opportunite, autrement });
    expect(ecrits).toEqual([]);
    expect(r.faits[0]).toContain("se relever");
  });
});

describe("V4-182 — un obstacle de hauteur connue sur un saut en longueur", () => {
  const avec = (landmark: string): PlanDuLieu => ({ ...lu, plan: { ...plan, furniture: [{ ...plan.furniture[0]!, id: "x", landmark }, plan.furniture[1]!] } });
  beforeEach(() => {
    participants[0] = { ...participants[0]!, pos_x: 5.75 };
  });
  it("un banc (0,5 m) : Athlétisme DD 10 ; réussi, il le franchit", async () => {
    const r = await placerDansLePlan(supabase, scene, { pcId: "pj", text: "je prends mon élan et je saute par-dessus le banc", lu: avec("un banc"), vitesse: 9, opportunite, autrement });
    expect(jets).toEqual([{ skill: "athletics", dc: 10 }]);
    expect((ecrits[0]!.position as { x: number }).x).toBeLessThan(3);
    expect(r.faits.join(" ")).toContain("franchit un banc");
  });
  it("raté, il heurte le banc et reste devant ; l'élan couru est dépensé", async () => {
    verdict = "fail";
    const r = await placerDansLePlan(supabase, scene, { pcId: "pj", text: "je prends mon élan et je saute par-dessus le banc", lu: avec("un banc"), vitesse: 9, opportunite, autrement });
    expect(ecrits[0]!.position).toBeUndefined();
    expect(moved()).toBe(3);
    expect(r.faits[0]).toContain("heurte un banc");
  });
  it("dos au mur, il n'a pas la place de prendre son élan", async () => {
    participants[0] = { ...participants[0]!, pos_x: 0.25 };
    const r = await placerDansLePlan(supabase, scene, { pcId: "pj", text: "je prends mon élan et je saute par-dessus la haie", lu, vitesse: 9, opportunite, autrement });
    expect(ecrits).toEqual([]);
    expect(r.faits[0]).toContain("pas la place de prendre son élan");
  });
  it("une armoire (2 m) : trop haute pour un saut en longueur, il ne s'élance pas", async () => {
    const r = await placerDansLePlan(supabase, scene, { pcId: "pj", text: "je prends mon élan et je saute par-dessus l'armoire", lu: avec("une armoire"), vitesse: 9, opportunite, autrement });
    expect(ecrits).toEqual([]);
    expect(jets).toEqual([]);
    expect(r.faits[0]).toContain("trop haut");
  });
});
