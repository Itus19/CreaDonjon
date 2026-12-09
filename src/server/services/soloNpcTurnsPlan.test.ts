import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { SpacePlan } from "@/src/core/worldgen/spacePlan";

/**
 * V3.2-127 — Le tour des PNJ sur le plan de la pièce. La base est simulée :
 * on vérifie qu'un PNJ au corps à corps trop loin s'approche sans frapper,
 * qu'un tireur à découvert gagne un abri, que le mobilier abrite la cible
 * d'un PNJ, et que les places gagnées s'écrivent.
 */

vi.mock("server-only", () => ({}));
// V4-70 : le début du tour du personnage a ses propres lectures, hors de ce que ces tests simulent.
vi.mock("@/src/server/services/debutDeTour", () => ({ debutDuTourDuPersonnage: async () => [] }));

const glyph = { char: "=", ink: "#a0703c", ground: "#2b1d12" };
/** Une cour de 30 × 10 m ; un muret (abri demi) au milieu. */
const cour: SpacePlan = {
  width: 30,
  depth: 10,
  exits: [{ to: "dehors", side: "south", at: 14, width: 1.5 }],
  furniture: [{ id: "un-muret-1", landmark: "un muret", x: 14, y: 3, w: 1, d: 4, blocksSight: false, cover: "half", glyph }],
  unplaced: [],
};
let plan: SpacePlan | null = cour;

type Ligne = { id: string; entity_id: string; label: string; is_ally: boolean; initiative: number; display_order: number; hp_current: number; hp_max: number; ac: number; conditions: string[]; pos_x: number | null; pos_y: number | null };
let lignes: Ligne[] = [];
let actions: Record<string, { name: string; text: string }[]> = {};
const positionsEcrites: { id: string; position: unknown }[] = [];
let roundsAvances = 0;

let enPause: Record<string, unknown> | undefined;
const scenesEcrites: Record<string, unknown>[] = [];
vi.mock("@/src/server/repos/sceneStates", () => ({
  getSceneState: async () => ({
    activeCombatId: "c1",
    locationId: "cour",
    present: lignes.filter((l) => !l.is_ally).map((l) => ({ entityId: l.entity_id, zone: "far" })),
    time: { day: 1, hour: 12, minute: 0 },
    ...(enPause ? { npcEnPause: enPause } : {}),
  }),
  putSceneState: async (_s: unknown, p: { state: Record<string, unknown> }) => {
    scenesEcrites.push(p.state);
  },
}));
/** V3.2-221 : la fenêtre de réaction du personnage touché (Bouclier) ; par défaut, aucune réaction possible. */
let reaction: { kind: "window"; windowId: string } | { kind: "continue"; touche: boolean } = { kind: "continue", touche: true };
vi.mock("@/src/server/services/soloRollWindow", () => ({ fenetreSurAttaqueDePnj: async () => reaction }));
vi.mock("@/src/server/repos/combats", () => ({
  getCombatById: async () => ({ id: "c1", status: "running", round: 1 }),
  listCombatParticipants: async () => lignes,
  updateCombat: async () => {
    roundsAvances += 1;
  },
  updateCombatParticipant: async (_s: unknown, id: string, patch: { position?: unknown }) => {
    positionsEcrites.push({ id, position: patch.position });
    return {};
  },
}));
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypeForEntities: async (_s: unknown, ids: string[]) =>
    ids.filter((id) => actions[id]).map((id) => ({
      entity_id: id,
      data: {
        __v: 1, size: "medium", creature_type: "humanoïde", alignment: "neutre", ac: { value: 12 }, hp: { value: 11, hit_dice: "2d8" }, speed: "9 m",
        abilities: { str: 12, dex: 12, con: 12, int: 10, wis: 10, cha: 10 }, traits: [], actions: actions[id], reactions: [], legendary_actions: [],
      },
    })),
}));
vi.mock("@/src/server/services/scenePlan", () => ({ planDeLaPiece: async () => (plan ? { plan } : null) }));
vi.mock("@/src/server/services/combats", () => ({
  orderParticipants: (rows: Ligne[]) => [...rows].sort((a, b) => b.initiative - a.initiative),
  endCombat: async () => undefined,
}));
vi.mock("@/src/server/services/targetedRoll", () => ({ applyResolvedEffects: async () => ({ changes: [] }) }));
vi.mock("@/src/server/services/sessions", () => ({ getOrOpenSessionForCampaign: async () => "s1" }));
vi.mock("@/src/server/repos/sessions", () => ({ insertSessionEvent: async () => undefined, nextEventSeq: async () => 1 }));
vi.mock("@/src/server/repos/activeEffects", () => ({ listFeatureEffectsForBearers: async () => [] }));
vi.mock("@/src/server/services/runtimeState", () => ({ getEntityRuntimeState: async () => ({ concentration: null }), applyRuntimeStateChange: async () => undefined }));
/** Un dé qui fait toujours 10 : une attaque à +4 fait 14. */
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: () => 9 } }));

const { jouerTourDesPnj } = await import("./soloNpcTurns");
const supabase = {} as SupabaseClient<Database>;

const pj = (x: number, y: number): Ligne => ({ id: "p-pj", entity_id: "pj", label: "Ysolde", is_ally: true, initiative: 20, display_order: 0, hp_current: 20, hp_max: 20, ac: 13, conditions: [], pos_x: x, pos_y: y });
const pnj = (id: string, x: number, y: number): Ligne => ({ id: `p-${id}`, entity_id: id, label: id, is_ally: false, initiative: 10, display_order: 1, hp_current: 11, hp_max: 11, ac: 12, conditions: [], pos_x: x, pos_y: y });
const epee = { name: "Épée", text: "Melee Attack Roll: +4, reach 1.5 m. Hit: 5 (1d6 + 2) slashing damage." };
const arc = { name: "Arc court", text: "Ranged Attack Roll: +4, range 24 m. Hit: 5 (1d6 + 2) piercing damage." };

beforeEach(() => {
  plan = cour;
  positionsEcrites.length = 0;
  scenesEcrites.length = 0;
  roundsAvances = 0;
  enPause = undefined;
  reaction = { kind: "continue", touche: true };
});

describe("le tour des PNJ sur le plan (V3.2-127)", () => {
  it("au corps à corps, trop loin : il s'approche de sa vitesse, sans frapper, et sa place s'écrit", async () => {
    lignes = [pj(1, 8), pnj("garde", 28, 8)];
    actions = { garde: [epee] };
    const faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    expect(faits[0]).toMatch(/^garde s'approche/);
    expect(faits.join(" ")).not.toContain("attaque");
    expect(positionsEcrites).toHaveLength(1);
    expect(positionsEcrites[0]!.id).toBe("p-garde");
  });

  it("à portée de sa vitesse : il va au contact et frappe", async () => {
    lignes = [pj(10, 8), pnj("garde", 16, 8)];
    actions = { garde: [epee] };
    const faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    expect(faits[0]).toMatch(/^garde s'approche \(.+ m\) et attaque Ysolde avec Épée : 14 \(dé : 10\) contre CA 13 — touché/);
  });

  it("un tireur à découvert gagne un abri, puis tire", async () => {
    lignes = [pj(2, 5), pnj("archer", 18, 9.5)];
    actions = { archer: [arc] };
    const faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    expect(faits[0]).toMatch(/^archer se met à l'abri \(abri demi, .+ m\) et attaque Ysolde avec Arc court/);
  });

  it("la cible d'un PNJ derrière le muret a +2 à la CA", async () => {
    // Le personnage s'abrite derrière le muret ; l'archer, déjà à l'abri derrière lui aussi, tire par-dessus.
    lignes = [pj(13.5, 5), pnj("archer", 25, 5)];
    actions = { archer: [arc] };
    plan = { ...cour, furniture: [...cour.furniture, { ...cour.furniture[0]!, id: "un-muret-2", x: 22, y: 3 }] };
    const faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    expect(faits[0]).toContain("contre CA 15 (abri : +2) — rat");
  });

  it("sans plan, le combat se joue par zones, comme avant", async () => {
    plan = null;
    lignes = [pj(1, 8), pnj("garde", 28, 8)];
    actions = { garde: [epee] };
    const faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    // Zone lue dans la scène : loin, sans arme à distance, il s'approche ; rien ne s'écrit sur le plan.
    expect(faits[0]).toBe("garde s'approche.");
    expect(positionsEcrites).toEqual([]);
  });
});

describe("une réaction pendant le tour des PNJ (V3.2-221)", () => {
  it("un coup qui touche le personnage arrête le tour : rien n'est infligé, le round ne finit pas, le coup attend dans la scène", async () => {
    lignes = [pj(10, 8), { ...pnj("gobelin", 11, 8), initiative: 15 }, pnj("loup", 9, 8)];
    actions = { gobelin: [epee], loup: [epee] };
    reaction = { kind: "window", windowId: "w1" };
    const faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    expect(faits.join(" ")).toContain("gobelin");
    expect(faits.join(" ")).toContain("peut réagir");
    expect(faits.join(" ")).not.toContain("loup");
    expect(roundsAvances).toBe(0);
    expect(scenesEcrites.at(-1)?.npcEnPause).toMatchObject({ pnjParticipantId: "p-gobelin", total: 14, ca: 13 });
  });

  it("à la reprise, Bouclier change le coup en raté, puis les suivants jouent avec +5 à la CA", async () => {
    lignes = [pj(10, 8), { ...pnj("gobelin", 11, 8), initiative: 15 }, pnj("loup", 9, 8)];
    actions = { gobelin: [epee], loup: [epee] };
    enPause = { combatId: "c1", pnjParticipantId: "p-gobelin", naturel: 10, total: 14, degats: 5, critique: false, ca: 13, phrase: "gobelin attaque Ysolde avec Épée : 14 (dé : 10) contre CA 13", types: "tranchants" };
    const faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj", reprise: { pnjParticipantId: "p-gobelin", touche: false, bonusCaPj: 5 } });
    expect(faits[0]).toBe("gobelin attaque Ysolde avec Épée : 14 (dé : 10) contre CA 13 — raté.");
    expect(faits.join(" ")).toMatch(/loup .*attaque Ysolde avec Épée : 14 \(dé : 10\) contre CA 18 — raté/);
    expect(roundsAvances).toBe(1);
    expect(scenesEcrites.at(-1)?.npcEnPause).toBeUndefined();
  });
});
