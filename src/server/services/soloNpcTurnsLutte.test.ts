import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { effectToRow, type ActiveDurableEffect } from "@/src/core/rules/durableEffects";

/**
 * V4-68 — la lutte au tour des PNJ (sans plan, par zones). La base est
 * simulée. Un garde qui veut arrêter empoigne le personnage, puis le jette
 * à terre ; un PNJ empoigné qui veut survivre se dégage ; une prise dont
 * l'agrippeur n'est plus au contact cesse ; un PNJ à terre se relève.
 */

// V4-124 : les états du ruleset, sans base : ceux du SRD.
vi.mock("@/src/server/services/definitionsDEtats", async () => {
  const { SRD_CONDITION_EFFECTS } = await import("@/src/core/rules/etats");
  return { definitionsDEtatsDeLaCampagne: async () => SRD_CONDITION_EFFECTS, definitionsDEtatsDuRuleset: async () => SRD_CONDITION_EFFECTS };
});
vi.mock("server-only", () => ({}));
vi.mock("@/src/server/services/debutDeTour", () => ({ debutDuTourDuPersonnage: async () => [] }));

type Ligne = { id: string; entity_id: string; label: string; is_ally: boolean; initiative: number; display_order: number; hp_current: number; hp_max: number; ac: number; conditions: string[]; pos_x: null; pos_y: null };
let lignes: Ligne[] = [];
let zone: "engaged" | "near" = "engaged";
let but: "arreter" | "survivre" | "vaincre" = "arreter";
let effetsEnBase: { id: string; entity_id: null; combat_participant_id: string; source_key: string; payload: unknown }[] = [];
const effetsPoses: { bearer: unknown; payload: unknown }[] = [];
const effetsRetires: string[] = [];
let effetsAppliques: { action: string; who?: string; key?: string }[] = [];

vi.mock("@/src/server/repos/sceneStates", () => ({
  getSceneState: async () => ({
    activeCombatId: "c1",
    locationId: "cour",
    present: lignes.filter((l) => !l.is_ally).map((l) => ({ entityId: l.entity_id, zone })),
    time: { day: 1, hour: 12, minute: 0 },
    combatMinds: { combatId: "c1", agresseurId: "pj", cibleId: "garde", esprits: Object.fromEntries(lignes.filter((l) => !l.is_ally).map((l) => [l.entity_id, { but, protege: null, mod: 0, etat: "combat", testes: ["half_hp", "outnumbered", "ally_down"] }])) },
  }),
  putSceneState: async () => undefined,
}));
vi.mock("@/src/server/services/soloRollWindow", () => ({
  fenetreSurAttaqueDePnj: async () => ({ kind: "continue", touche: true }),
  fenetreSurDegatsDePnj: async (_s: unknown, p: { degats: number }) => ({ kind: "continue", degats: p.degats, names: null }),
  fenetreSurTestDePnj: async (_s: unknown, p: { total: number; dc: number }) => ({ kind: "continue", reussi: p.total >= p.dc, names: null }),
  fenetreSurSauvegardeDuPj: async (_s: unknown, p: { total: number; dc: number }) => ({ kind: "continue", reussi: p.total >= p.dc, names: null }),
}));
vi.mock("@/src/server/repos/combats", () => ({
  getCombatById: async () => ({ id: "c1", status: "running", round: 1 }),
  listCombatParticipants: async () => lignes,
  updateCombat: async () => undefined,
  updateCombatParticipant: async () => ({}),
}));
/** V4-198 — l'Adhérence de la mimique : le dégagement subit le désavantage. */
const ADHERENCE = { name: "Adhérence", text: "Les tests de caractéristique visant à s'extraire de cette prise subissent le Désavantage." };
const epee = { name: "Épée", text: "Melee Attack Roll: +4, reach 1.5 m. Hit: 5 (1d6 + 2) slashing damage." };
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypeForEntities: async (_s: unknown, ids: string[]) =>
    ids.filter((id) => id !== "pj").map((id) => ({
      entity_id: id,
      data: {
        __v: 1, size: "Medium", creature_type: "Humanoid", ac: { value: 12 }, hp: { value: 11 }, speed: "9 m",
        abilities: { str: 12, dex: 12, con: 12, int: 10, wis: 10, cha: 10 }, traits: id === "mimique" ? [ADHERENCE] : [], actions: [epee], reactions: [], legendary_actions: [],
      },
    })),
  updateBlockWithVersionCheck: async () => true,
}));
vi.mock("@/src/server/services/scenePlan", () => ({ planDeLaPiece: async () => null }));
vi.mock("@/src/server/services/combats", () => ({
  orderParticipants: (rows: Ligne[]) => [...rows].sort((a, b) => b.initiative - a.initiative),
  endCombat: async () => undefined,
  patchCombatParticipant: async () => undefined,
}));
vi.mock("@/src/server/services/targetedRoll", () => ({
  applyResolvedEffects: async (_s: unknown, p: { effects: typeof effetsAppliques }) => {
    effetsAppliques = p.effects;
    return { changes: [] };
  },
}));
/** La fiche du personnage : Force +0, maîtrise +2 (DD de lutte 10), sauvegardes à +0. */
vi.mock("@/src/server/services/characterActions", () => ({
  resolveCharacterActionContext: async () => ({
    sheet: {
      size: { value: "medium", sources: [] },
      proficiencyBonus: 2,
      abilities: Object.fromEntries(["str", "dex", "con", "int", "wis", "cha"].map((c) => [c, { mod: 0 }])),
      concentrationKept: [], features: [], savingThrows: Object.fromEntries(["str", "dex", "con", "int", "wis", "cha"].map((c) => [c, { mod: 0 }])),
    },
  }),
}));
vi.mock("@/src/server/services/sessions", () => ({ getOrOpenSessionForCampaign: async () => "s1" }));
vi.mock("@/src/server/repos/sessions", () => ({ insertSessionEvent: async () => ({ id: "e1" }), nextEventSeq: async () => 1 }));
vi.mock("@/src/server/repos/activeEffects", () => ({
  listFeatureEffectsForBearers: async () => effetsEnBase,
  insertFeatureEffect: async (_s: unknown, p: { bearer: unknown; payload: unknown }) => {
    effetsPoses.push(p);
  },
  deleteFeatureEffect: async (_s: unknown, id: string) => {
    effetsRetires.push(id);
  },
}));
vi.mock("@/src/server/services/runtimeState", () => ({ getEntityRuntimeState: async () => ({ concentration: null }), applyRuntimeStateChange: async () => undefined }));
vi.mock("@/src/server/services/effectExpiry", () => ({ expireFeatureEffects: async () => [] }));
vi.mock("@/src/server/services/repeatSaves", () => ({ rollRepeatSavesAtTurnEnd: async () => [] }));
vi.mock("@/src/server/services/concentrationDesPnj", () => ({ jetsDeConcentration: async () => [] }));
/** Un dé qui fait toujours 10. */
let desSuite: number[] = [];
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: () => (desSuite.length > 0 ? desSuite.shift()! : 9) } }));

const { jouerTourDesPnj } = await import("./soloNpcTurns");
const supabase = {} as SupabaseClient<Database>;

const pj = (conditions: string[] = []): Ligne => ({ id: "p-pj", entity_id: "pj", label: "Ysolde", is_ally: true, initiative: 20, display_order: 0, hp_current: 20, hp_max: 20, ac: 13, conditions, pos_x: null, pos_y: null });
const garde = (conditions: string[] = []): Ligne => ({ id: "p-garde", entity_id: "garde", label: "le garde", is_ally: false, initiative: 10, display_order: 1, hp_current: 11, hp_max: 11, ac: 12, conditions, pos_x: null, pos_y: null });

/** L'effet qui tient l'empoignade de `cible` par `source`, tel que `poserEtatAvecSource` l'écrit. */
function prise(cible: string, source: string) {
  const effet: ActiveDurableEffect = {
    instanceId: `etat_pose:grappled:participant:${cible}`, effectId: "etat_pose:grappled", activationId: "etat_pose:grappled", label: "grappled",
    bearer: `participant:${cible}`, source: `participant:${source}`, conditions: ["grappled"], modifiers: [], concentration: false, endsOn: [],
    remainingRounds: null, untilTurnEnd: null, untilRest: false, tokenGrants: null, tokenUsesLeft: 0, startedRound: 1,
  };
  const row = effectToRow(effet, "etat_pose:grappled");
  return { id: `eff-${cible}`, entity_id: null, combat_participant_id: cible, source_key: row.source_key, payload: row.payload };
}

beforeEach(() => {
  desSuite = [];
  zone = "engaged";
  but = "arreter";
  effetsEnBase = [];
  effetsPoses.length = 0;
  effetsRetires.length = 0;
  effetsAppliques = [];
});

describe("V4-68 — la lutte au tour des PNJ", () => {
  it("un garde qui veut arrêter empoigne le personnage : sauvegarde au serveur, Empoigné avec sa source", async () => {
    lignes = [pj(), garde()];
    const faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    // Force 12 (+1), maîtrise 2 : DD 11 ; la sauvegarde du personnage fait 10.
    expect(faits.join(" ")).toContain("le garde tente d'empoigner Ysolde : sauvegarde de Force (10 contre DD 11) — ratée : Ysolde est empoigné par le garde.");
    expect(effetsAppliques).toContainEqual({ action: "apply_condition", who: "participant:p-pj", key: "grappled" });
    expect(effetsPoses).toHaveLength(1);
    expect(JSON.stringify(effetsPoses[0]!.payload)).toContain("participant:p-garde");
    expect(faits.join(" ")).not.toContain("attaque");
  });

  it("proche, il s'approche et empoigne", async () => {
    zone = "near";
    lignes = [pj(), garde()];
    const faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    expect(faits.join(" ")).toContain("le garde s'approche et tente d'empoigner Ysolde");
  });

  it("sa prise tenue, il la jette à terre ; à terre et tenue, il frappe", async () => {
    lignes = [pj(["grappled"]), garde()];
    effetsEnBase = [prise("p-pj", "p-garde")];
    let faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    expect(faits.join(" ")).toContain("tente de jeter à terre Ysolde");
    expect(effetsAppliques).toContainEqual({ action: "apply_condition", who: "participant:p-pj", key: "prone" });
    lignes = [pj(["grappled", "prone"]), garde()];
    faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    expect(faits.join(" ")).toContain("attaque Ysolde avec Épée");
  });

  it("un PNJ empoigné qui veut survivre se dégage par son action (Athlétisme contre le DD de l'agrippeur)", async () => {
    but = "survivre";
    lignes = [pj(), garde(["grappled"])];
    effetsEnBase = [prise("p-garde", "p-pj")];
    const faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    // DD du personnage : 8 + 0 + 2 = 10 ; Athlétisme du garde : 10 + 1 = 11.
    expect(faits.join(" ")).toContain("le garde se dégage (Athlétisme : 11 contre DD 10) : Ysolde ne le tient plus.");
    expect(effetsAppliques).toContainEqual({ action: "remove_condition", who: "participant:p-garde", key: "grappled" });
    expect(effetsRetires).toEqual(["eff-p-garde"]);
  });

  it("V4-198 — empoigné par la mimique compagne, il garde le pire dé et la prise tient", async () => {
    but = "survivre";
    const mimique: Ligne = { id: "p-mimique", entity_id: "mimique", label: "la mimique", is_ally: true, initiative: 5, display_order: 2, hp_current: 58, hp_max: 58, ac: 12, conditions: [], pos_x: null, pos_y: null };
    lignes = [pj(), garde(["grappled"]), mimique];
    effetsEnBase = [prise("p-garde", "p-mimique")];
    desSuite = [17, 2]; // 18 puis 3 : le pire dé reste.
    const faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    // DD de la mimique : 8 + 1 + 2 = 11 ; le garde : 3 + 1 = 4.
    expect(faits.join(" ")).toContain("Athlétisme : 4 contre DD 11");
    expect(effetsRetires).toEqual([]);
  });

  it("empoigné par le personnage qu'il veut frapper, au contact : il reste et frappe", async () => {
    but = "vaincre";
    lignes = [pj(), garde(["grappled"])];
    effetsEnBase = [prise("p-garde", "p-pj")];
    const faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    expect(faits.join(" ")).not.toContain("dégage");
    expect(faits.join(" ")).toContain("attaque Ysolde");
  });

  it("repoussé hors du contact de son agrippeur, la prise cesse avant qu'il agisse", async () => {
    but = "vaincre";
    zone = "near";
    lignes = [pj(), garde(["grappled"])];
    effetsEnBase = [prise("p-garde", "p-pj")];
    const faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    expect(faits[0]).toBe("le garde n'est plus empoigné par Ysolde.");
    expect(effetsRetires).toEqual(["eff-p-garde"]);
    expect(faits.join(" ")).toContain("s'approche");
  });

  it("à terre, un PNJ se relève, puis agit", async () => {
    but = "vaincre";
    lignes = [pj(), garde(["prone"])];
    const faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    expect(faits[0]).toBe("le garde se relève.");
    expect(effetsAppliques).toContainEqual({ action: "remove_condition", who: "participant:p-garde", key: "prone" });
    expect(faits.join(" ")).toContain("attaque Ysolde");
  });
});

// V4-198 : le repos long des PNJ lit leur agenda complet.
vi.mock("@/src/server/repos/lifeAgenda", () => ({ listActiveAgenda: async () => [] }));
