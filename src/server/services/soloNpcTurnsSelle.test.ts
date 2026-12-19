import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";

/**
 * V4-188 (« Compléter d'abord ») — le PNJ qui monte de lui-même en solo : à
 * pied, sans ennemi au contact, à côté d'un cheval de son camp, il saute en
 * selle ; contrôlé, le cheval n'a plus de tour à lui. La base est simulée.
 */

// V4-124 : les états du ruleset, sans base : ceux du SRD.
vi.mock("@/src/server/services/definitionsDEtats", async () => {
  const { SRD_CONDITION_EFFECTS } = await import("@/src/core/rules/etats");
  return { definitionsDEtatsDeLaCampagne: async () => SRD_CONDITION_EFFECTS, definitionsDEtatsDuRuleset: async () => SRD_CONDITION_EFFECTS };
});
vi.mock("server-only", () => ({}));

type Ligne = { id: string; entity_id: string | null; label: string; is_ally: boolean; initiative: number; display_order: number; hp_current: number; hp_max: number; ac: number; conditions: string[]; pos_x: null; pos_y: null; turn_usage: unknown };
let lignes: Ligne[] = [];
let zone: "engaged" | "near" = "engaged";
let enPause: Record<string, unknown> | undefined;
const scenesEcrites: Record<string, unknown>[] = [];
const evenements: Record<string, unknown>[] = [];
const effets: unknown[] = [];

vi.mock("@/src/server/repos/sceneStates", () => ({
  getSceneState: async () => ({
    activeCombatId: "c1",
    locationId: "cour",
    present: [{ entityId: "brigand", zone }, { entityId: "cheval", zone }],
    time: { day: 1, hour: 12, minute: 0 },
    combatMinds: { combatId: "c1", agresseurId: "pj", cibleId: "brigand", esprits: { brigand: { but: "vaincre", protege: null, mod: 5, etat: "combat", testes: [] }, cheval: { but: "vaincre", protege: null, mod: 5, etat: "combat", testes: [] } } },
    ...(enPause ? { npcEnPause: enPause } : {}),
  }),
  putSceneState: async (_s: unknown, p: { state: Record<string, unknown> }) => {
    scenesEcrites.push(p.state);
  },
}));
vi.mock("@/src/server/services/soloRollWindow", () => ({
  fenetreSurAttaqueDePnj: async () => ({ kind: "continue", touche: true }),
  fenetreSurDegatsDePnj: async (_s: unknown, p: { degats: number }) => ({ kind: "continue", degats: p.degats, names: null }),
  fenetreSurTestDePnj: async (_s: unknown, p: { total: number; dc: number }) => ({ kind: "continue", reussi: p.total >= p.dc, names: null }),
  fenetreSurSauvegardeDuPj: async (_s: unknown, p: { total: number; dc: number }) => ({ kind: "continue", reussi: p.total >= p.dc, names: null }),
}));
vi.mock("@/src/server/services/debutDeTour", () => ({ debutDuTourDuPersonnage: async () => [] }));
vi.mock("@/src/server/repos/combats", () => ({
  getActiveCombatForCampaign: async () => null,
  getCombatById: async () => ({ id: "c1", status: "running", round: 2, turn_index: 0 }),
  listCombatParticipants: async () => lignes,
  updateCombat: async () => undefined,
  updateCombatParticipant: async () => ({}),
}));
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypeForEntities: async (_s: unknown, ids: string[]) =>
    ids.filter((id) => id === "brigand" || id === "cheval").map((id) => ({
      entity_id: id,
      data: {
        __v: 1, size: id === "cheval" ? "large" : "medium", creature_type: "humanoïde", ac: { value: 12 }, hp: { value: 11 }, speed: id === "cheval" ? "18 m" : "9 m",
        abilities: { str: 12, dex: 12, con: 12, int: 10, wis: 10, cha: 10 }, traits: [], reactions: [], legendary_actions: [],
        actions: [{ name: "Épée", text: "Melee Attack Roll: +4, reach 5 ft. Hit: 5 (1d6 + 2) slashing damage." }],
      },
    })),
}));
vi.mock("@/src/server/services/scenePlan", () => ({ planDeLaPiece: async () => null, abriDuLieuSansPlan: async () => null }));
vi.mock("@/src/server/services/characterActions", () => ({ resolveCharacterActionContext: async () => null }));
vi.mock("@/src/server/services/combats", () => ({
  orderParticipants: (rows: Ligne[]) => [...rows].sort((a, b) => b.initiative - a.initiative),
  endCombat: async () => undefined,
  patchCombatParticipant: async () => undefined,
}));
vi.mock("@/src/server/services/targetedRoll", () => ({
  applyResolvedEffects: async (_s: unknown, p: { effects: unknown[] }) => {
    effets.push(...p.effects);
    return { changes: [] };
  },
}));
vi.mock("@/src/server/services/sessions", () => ({ getOrOpenSessionForCampaign: async () => "s1" }));
vi.mock("@/src/server/repos/sessions", () => ({
  insertSessionEvent: async (_s: unknown, e: { payload: Record<string, unknown> }) => {
    evenements.push(e.payload);
    return { id: "e1" };
  },
  nextEventSeq: async () => 1,
}));
vi.mock("@/src/server/repos/activeEffects", () => ({ listFeatureEffectsForBearers: async () => [] }));
vi.mock("@/src/server/services/runtimeState", () => ({ getEntityRuntimeState: async () => ({ concentration: null }), applyRuntimeStateChange: async () => undefined }));
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: () => 9 } }));

const { jouerTourDesPnj } = await import("./soloNpcTurns");
const supabase = {} as SupabaseClient<Database>;

const ligne = (id: string, entity: string, label: string, ally: boolean, initiative: number, conditions: string[] = []): Ligne => ({
  id, entity_id: entity, label, is_ally: ally, initiative, display_order: 0, hp_current: 11, hp_max: 11, ac: 12, conditions, pos_x: null, pos_y: null, turn_usage: { reaction_at: null, once: {} },
});
const jouer = () => jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
const poses = () => effets.filter((e): e is { action: string; who: string; key: string } => (e as { action: string }).action === "apply_condition");

beforeEach(() => {
  zone = "near";
  enPause = undefined;
  scenesEcrites.length = 0;
  evenements.length = 0;
  effets.length = 0;
  lignes = [ligne("l-pj", "pj", "Ysolde", true, 20), ligne("l-b", "brigand", "le brigand", false, 15), ligne("l-c", "cheval", "Cheval de selle", false, 10)];
});

describe("V4-188 — le PNJ qui monte de lui-même", () => {
  it("à pied, loin du personnage, il saute sur le cheval de son camp ; le cheval, contrôlé, ne joue plus son tour", async () => {
    const faits = await jouer();
    expect(faits).toContain("le brigand saute en selle sur Cheval de selle.");
    expect(poses().map((e) => [e.who, e.key])).toEqual(expect.arrayContaining([["participant:l-b", "en_selle_sur:l-c"], ["participant:l-c", "monture_de:l-b:controlee"]]));
    expect(faits.some((f) => f.startsWith("Cheval de selle"))).toBe(false);
  });
  it("au contact d'un ennemi, il ne monte pas", async () => {
    zone = "engaged";
    const faits = await jouer();
    expect(faits).not.toContain("le brigand saute en selle sur Cheval de selle.");
  });
  it("déjà en selle, il ne remonte pas", async () => {
    lignes = [ligne("l-pj", "pj", "Ysolde", true, 20), ligne("l-b", "brigand", "le brigand", false, 15, ["en_selle_sur:l-c"]), ligne("l-c", "cheval", "Cheval de selle", false, 10, ["monture_de:l-b:controlee"])];
    const faits = await jouer();
    expect(faits.some((f) => f.includes("saute en selle"))).toBe(false);
  });
});

// V4-198 : le repos long des PNJ lit leur agenda complet.
vi.mock("@/src/server/repos/lifeAgenda", () => ({ listActiveAgenda: async () => [] }));
