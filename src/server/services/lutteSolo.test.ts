import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { SceneState } from "@/src/core/rules/scene";
import type { CharacterActionContext } from "@/src/server/services/characterActions";

/**
 * V4-68 — la lutte du personnage solo, par la phrase. La base est simulée :
 * « je l'empoigne » fait sauvegarder le PNJ au serveur et pose Empoigné avec
 * sa source ; « je le pousse à terre » le renverse ; « je me relève » coûte la
 * moitié de la Vitesse ; « je me dégage » lance un test contre le DD de l'agrippeur.
 */

// V4-124 : les états du ruleset, sans base : ceux du SRD.
vi.mock("@/src/server/services/definitionsDEtats", async () => {
  const { SRD_CONDITION_EFFECTS } = await import("@/src/core/rules/etats");
  return { definitionsDEtatsDeLaCampagne: async () => SRD_CONDITION_EFFECTS, definitionsDEtatsDuRuleset: async () => SRD_CONDITION_EFFECTS };
});
vi.mock("server-only", () => ({}));

type Ligne = { id: string; combat_id: string; entity_id: string; label: string; is_ally: boolean; initiative: number; display_order: number; hp_current: number; conditions: string[]; pos_x: null; pos_y: null; turn_usage: unknown };
let lignes: Ligne[] = [];
let effetsEnBase: unknown[] = [];
const patches: { id: string; conditions?: string[] }[] = [];
const comptes: unknown[] = [];
const effetsPoses: { bearer: unknown; payload: unknown }[] = [];
const effetsRetires: string[] = [];
let de = 9;

vi.mock("@/src/server/repos/combats", () => ({
  getActiveCombatForCampaign: async () => ({ id: "c1", status: "running", round: 1, turn_index: 0 }),
  getCombatById: async () => ({ id: "c1", status: "running", round: 1, turn_index: 0 }),
  listCombatParticipants: async () => lignes,
  updateCombatParticipant: async (_s: unknown, _id: string, p: { turnUsage?: unknown }) => {
    comptes.push(p.turnUsage);
    return {};
  },
}));
vi.mock("@/src/server/services/combats", () => ({
  orderParticipants: (rows: Ligne[]) => [...rows].sort((a, b) => b.initiative - a.initiative),
  patchCombatParticipant: async (_s: unknown, p: { participantId: string; patch: { conditions?: string[] } }) => {
    patches.push({ id: p.participantId, conditions: p.patch.conditions });
    return null;
  },
}));
vi.mock("@/src/server/services/engineSigning", () => ({ applySignedEngineChange: async () => undefined, readCombatParticipantsSigned: async () => [] }));
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypeForEntities: async (_s: unknown, ids: string[]) =>
    ids.filter((id) => id !== "pj").map((id) => ({
      entity_id: id,
      data: {
        __v: 1, size: id === "ogre" ? "Huge" : "Medium", creature_type: "Humanoid", ac: { value: 12 }, hp: { value: 11 }, speed: "9 m",
        abilities: { str: 12, dex: 12, con: 12, int: 10, wis: 10, cha: 10 }, traits: [], actions: [], reactions: [], legendary_actions: [],
      },
    })),
}));
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => null }));
vi.mock("@/src/server/services/scenePlan", () => ({ planDeLaPiece: async () => null }));
vi.mock("@/src/server/services/soloSpells", () => ({ objetsTenus: () => [] }));
vi.mock("@/src/server/repos/activeEffects", () => ({
  listFeatureEffectsForBearers: async () => effetsEnBase,
  insertFeatureEffect: async (_s: unknown, p: { bearer: unknown; payload: unknown }) => {
    effetsPoses.push(p);
  },
  deleteFeatureEffect: async (_s: unknown, id: string) => {
    effetsRetires.push(id);
  },
}));
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: () => de } }));

const { jouerLutteSolo } = await import("./lutteSolo");
const supabase = {} as SupabaseClient<Database>;

const ligne = (id: string, label: string, ally: boolean, conditions: string[] = []): Ligne => ({
  id: `p-${id}`, combat_id: "c1", entity_id: id, label, is_ally: ally, initiative: ally ? 20 : 10, display_order: 0, hp_current: 10, conditions, pos_x: null, pos_y: null, turn_usage: null,
});
const scene = (zones: Record<string, "engaged" | "near">) => ({ present: Object.entries(zones).map(([entityId, zone]) => ({ entityId, zone })) }) as unknown as SceneState;
/** Force +3, maîtrise +2 : DD de lutte 13. Athlétisme +5, Acrobaties +1. Vitesse 30 pi (9 m). */
const ctx = {
  sheet: {
    size: { value: "medium", sources: [] },
    attacksPerAction: 1,
    proficiencyBonus: 2,
    abilities: { str: { mod: 3 } },
    speed: { value: 30 },
    skills: { athletics: { mod: 5 }, acrobatics: { mod: 1 } },
  },
} as unknown as CharacterActionContext;
const jouer = (text: string, zones: Record<string, "engaged" | "near"> = { garde: "engaged" }) =>
  jouerLutteSolo(supabase, { campaignId: "camp", entityId: "pj", callerId: "u", text, scene: scene(zones), ctx });

beforeEach(() => {
  lignes = [ligne("pj", "Ysolde", true), ligne("garde", "le garde", false)];
  effetsEnBase = [];
  patches.length = 0;
  comptes.length = 0;
  effetsPoses.length = 0;
  effetsRetires.length = 0;
  de = 9;
});

describe("V4-68 — la lutte du personnage solo", () => {
  it("« je l'empoigne » : sauvegarde du PNJ au serveur, Empoigné sur un échec, avec sa source", async () => {
    const r = await jouer("Je l'empoigne par le col");
    // Sauvegarde du garde : 10 + 1 = 11 contre DD 13.
    expect(r!.fait).toBe(
      "Ysolde tente d'empoigner le garde : sauvegarde de Force (11 contre DD 13) — ratée : le garde est empoigné par Ysolde (Vitesse 0, désavantage pour attaquer quelqu'un d'autre que Ysolde)."
    );
    expect(patches).toEqual([{ id: "p-garde", conditions: ["grappled"] }]);
    expect(JSON.stringify(effetsPoses[0]!.payload)).toContain("participant:p-pj");
    // Le geste remplace une attaque : le compte du tour est écrit.
    expect(comptes).toHaveLength(1);
  });

  it("une sauvegarde réussie : rien ne change", async () => {
    de = 19;
    const r = await jouer("j'empoigne le garde");
    expect(r!.fait).toContain("— réussie");
    expect(patches).toHaveLength(0);
  });

  it("« je le pousse à terre » : À terre sur un échec", async () => {
    const r = await jouer("je le pousse à terre");
    expect(r!.fait).toContain("tente de jeter à terre le garde");
    expect(patches).toEqual([{ id: "p-garde", conditions: ["prone"] }]);
  });

  it("« je le repousse » sans plan : hors de son contact", async () => {
    const r = await jouer("je le repousse");
    expect(r!.zone).toEqual({ entityId: "garde", zone: "near" });
  });

  it("personne au contact, ou une créature trop grande : refusé sans rien dépenser", async () => {
    expect((await jouer("je l'empoigne", { garde: "near" }))!.fait).toContain("aucun ennemi n'est à son contact");
    lignes = [ligne("pj", "Ysolde", true), ligne("ogre", "l'ogre", false)];
    expect((await jouer("j'empoigne l'ogre", { ogre: "engaged" }))!.fait).toContain("bien trop grand");
    expect(comptes).toHaveLength(0);
  });

  it("« je pousse la porte » n'est pas une lutte", async () => {
    expect(await jouer("je pousse la porte")).toBeNull();
  });

  it("« je me relève » : la moitié de la Vitesse, À terre retiré ; seulement à terre", async () => {
    expect(await jouer("je me relève")).toBeNull();
    lignes = [ligne("pj", "Ysolde", true, ["prone"]), ligne("garde", "le garde", false)];
    const r = await jouer("je me relève");
    expect(r!.fait).toContain("se relève");
    expect(r!.geste.budget.moved).toBe(4.5);
    expect(patches).toEqual([{ id: "p-pj", conditions: [] }]);
  });

  it("empoigné, il ne peut pas se relever (Vitesse 0)", async () => {
    lignes = [ligne("pj", "Ysolde", true, ["prone", "grappled"]), ligne("garde", "le garde", false)];
    expect((await jouer("je me relève"))!.fait).toContain("ne peut pas se relever");
  });

  it("V4-195 : sous Fou rire, il ne peut pas se relever par ses propres moyens", async () => {
    lignes = [ligne("pj", "Ysolde", true, ["prone", "incapacitated"]), ligne("garde", "le garde", false)];
    const { effectToRow, instantiateDurableEffect } = await import("@/src/core/rules/durableEffects");
    const rire = instantiateDurableEffect(
      { id: "hideous-laughter", label: { fr: "Fou rire" }, conditions: ["prone", "incapacitated"], modifiers: [], duration: { unit: "minute", amount: 1 }, concentration: true, ends_on: [], token: null, restrictions: ["no_stand_up"] },
      { bearer: "pj", source: "mage", activationId: "hideous-laughter", round: 1, currentTurn: null },
    );
    const row = effectToRow(rire, "hideous-laughter");
    effetsEnBase = [{ id: "fx1", entity_id: "pj", combat_participant_id: null, ...row }];
    const r = await jouer("je me relève");
    expect(r!.fait).toBe("Ysolde ne peut pas se relever par ses propres moyens (Fou rire).");
    expect(patches).toHaveLength(0);
  });

  it("« je me dégage » : Athlétisme (le meilleur) contre le DD de l'agrippeur, l'effet retiré", async () => {
    lignes = [ligne("pj", "Ysolde", true, ["grappled"]), ligne("garde", "le garde", false)];
    const { effectToRow } = await import("@/src/core/rules/durableEffects");
    const row = effectToRow(
      { instanceId: "x", effectId: "etat_pose:grappled", activationId: "etat_pose:grappled", label: "grappled", bearer: "participant:p-pj", source: "participant:p-garde", conditions: ["grappled"], modifiers: [], concentration: false, endsOn: [], remainingRounds: null, untilTurnEnd: null, untilRest: false, tokenGrants: null, tokenUsesLeft: 0, startedRound: 1 },
      "etat_pose:grappled"
    );
    effetsEnBase = [{ id: "eff-1", entity_id: null, combat_participant_id: "p-pj", source_key: row.source_key, payload: row.payload }];
    const r = await jouer("je me dégage de son étreinte");
    // DD du garde : 8 + 1 + 2 = 11 ; Athlétisme : 10 + 5 = 15.
    expect(r!.fait).toBe("Ysolde se dégage (Athlétisme : 15 (dé : 10) contre DD 11) — réussi : le garde ne le tient plus, sa Vitesse lui revient.");
    expect(patches).toEqual([{ id: "p-pj", conditions: [] }]);
    expect(effetsRetires).toEqual(["eff-1"]);
  });

  it("« je me dégage » sans être empoigné : pas une lutte", async () => {
    expect(await jouer("je me dégage de là")).toBeNull();
  });
});
