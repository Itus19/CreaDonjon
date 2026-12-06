import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { emptyScene, type SceneState } from "@/src/core/rules/scene";
import type { PlanFurniture, SpacePlan } from "@/src/core/worldgen/spacePlan";

/**
 * V3.2-140 — La base est simulée ; on vérifie ce que la route enverrait : un
 * présent caché derrière l'armoire ne part jamais, un déplacement passe par le
 * moteur, et une partie qui n'est pas la sienne ne montre rien.
 */

vi.mock("server-only", () => ({}));

const glyph = { char: "a", ink: "#8a7f6e", ground: "#1c1a17" };
const meuble = (id: string, x: number, y: number, w: number, d: number, more: Partial<PlanFurniture> = {}): PlanFurniture => ({
  id, landmark: id, x, y, w, d, blocksSight: true, cover: "total", glyph, ...more,
});
/** 9 × 6 m coupée par un mur d'armoires ; on entre par le sud, à l'ouest de l'armoire. */
const plan: SpacePlan = {
  width: 9,
  depth: 6,
  exits: [{ to: "dehors", side: "south", at: 1.5, width: 1.5 }],
  furniture: [meuble("armoire", 4.5, 0, 1.5, 6)],
  unplaced: [],
};

let campagne: { mode: string; gm_user_id: string } | null;
let scene: SceneState | null;
let ecrite: SceneState | null;

vi.mock("@/src/server/repos/campaigns", () => ({
  getCampaignById: async () => campagne,
  getClaimedCharacterEntityId: async () => "pj",
}));
vi.mock("@/src/server/repos/sceneStates", () => ({
  getSceneState: async () => scene,
  putSceneState: async (_s: unknown, p: { state: SceneState }) => {
    ecrite = p.state;
  },
}));
vi.mock("@/src/server/repos/entities", () => ({
  listEntitiesByIds: async (_s: unknown, ids: string[]) => ids.map((id) => ({ id, name: id === "aubergiste" ? "Bertrand" : "Le guetteur" })),
}));
vi.mock("@/src/server/services/characterActions", () => ({
  resolveCharacterActionContext: async () => ({ entityName: "Ilse", sheet: { light: null, senses: {} } }),
}));
vi.mock("@/src/server/services/scenePlan", async (importOriginal) => {
  const vrai = await importOriginal<typeof import("@/src/server/services/scenePlan")>();
  return {
    ...vrai,
    planDeLaPiece: async () => ({ plan, ignored: [], rooms: [], spaceKey: "@lieu", spaces: ["@lieu"], exposure: "indoor", seed: 1, marks: [] }),
  };
});

const { loadVueDuPlan, deplacerSurLePlan } = await import("./vueDuPlan");
const supabase = {} as SupabaseClient<Database>;
const qui = { campaignId: "c", userId: "u" };

beforeEach(() => {
  campagne = { mode: "solo", gm_user_id: "u" };
  const base = emptyScene("auberge", { day: 1, hour: 12, minute: 0 });
  scene = {
    ...base,
    present: [
      { entityId: "aubergiste", zone: "near" },
      { entityId: "guetteur", zone: "far" },
    ],
    positions: { locationId: "auberge", room: null, at: { pj: { x: 0.75, y: 3 }, aubergiste: { x: 2.5, y: 4.5 }, guetteur: { x: 8, y: 3 } } },
  };
  ecrite = null;
});

describe("loadVueDuPlan", () => {
  it("n'envoie que ce que le personnage voit : jamais le présent caché derrière l'armoire", async () => {
    const r = await loadVueDuPlan(supabase, qui);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.view.people.map((p) => p.name).sort()).toEqual(["Bertrand", "Ilse"]);
    expect(JSON.stringify(r.view)).not.toContain("guetteur");
    expect(JSON.stringify(r.view)).not.toContain("Le guetteur");
    expect(r.view.cle).toBe("auberge/@lieu");
  });

  it("ne montre rien hors d'une partie solo, ni à une autre personne, ni en combat", async () => {
    campagne = { mode: "table", gm_user_id: "u" };
    expect(await loadVueDuPlan(supabase, qui)).toEqual({ ok: false, reason: "not_solo" });
    campagne = { mode: "solo", gm_user_id: "autre" };
    expect(await loadVueDuPlan(supabase, qui)).toEqual({ ok: false, reason: "forbidden" });
    campagne = { mode: "solo", gm_user_id: "u" };
    scene = { ...scene!, activeCombatId: "combat" };
    expect(await loadVueDuPlan(supabase, qui)).toEqual({ ok: false, reason: "in_combat" });
  });
});

describe("deplacerSurLePlan", () => {
  it("le moteur choisit la place, l'écrit dans la scène et rend la vue d'après", async () => {
    const r = await deplacerSurLePlan(supabase, { ...qui, target: { x: 7.5, y: 1 } });
    expect(r.ok).toBe(true);
    const pj = ecrite?.positions?.at.pj;
    expect(pj).toBeDefined();
    // Une place libre, hors de l'armoire.
    expect(pj!.x < 4.5 || pj!.x > 6).toBe(true);
    if (r.ok) expect(r.view.people.find((p) => p.kind === "pc")).toMatchObject({ x: pj!.x, y: pj!.y });
  });

  it("refuse un point hors du plan sans rien écrire", async () => {
    const r = await deplacerSurLePlan(supabase, { ...qui, target: { x: 30, y: 2 } });
    expect(r).toEqual({ ok: false, reason: "no_place" });
    expect(ecrite).toBeNull();
  });
});
