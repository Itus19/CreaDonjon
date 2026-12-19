import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { effectToRow, type ActiveDurableEffect } from "@/src/core/rules/durableEffects";

/**
 * V4-119 — les bottes d'armes au tour des PNJ (sans plan, par zones), pour
 * ceux qui ont le trait « Maîtrise des armes » (choix de l'auteur, 9 décembre).
 * La base est simulée, le dé fait toujours 10.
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
let but: "arreter" | "survivre" | "vaincre" = "vaincre";
let traits: { name: string; text: string }[] = [];
let epee = { name: "Épée longue", text: "Melee Attack Roll: +4, reach 1.5 m. Hit: 6 (1d8 + 2) slashing damage." };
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
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypeForEntities: async (_s: unknown, ids: string[]) =>
    ids.filter((id) => id !== "pj").map((id) => ({
      entity_id: id,
      data: {
        __v: 1, size: "Medium", creature_type: "Humanoid", ac: { value: 12 }, hp: { value: 11 }, speed: "9 m",
        abilities: { str: 12, dex: 12, con: 12, int: 10, wis: 10, cha: 10 }, traits, actions: [epee], reactions: [], legendary_actions: [],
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
vi.mock("@/src/server/services/bottesDesPnj", () => ({
  armesAvecBottes: async () => [
    { noms: ["Longsword", "Épée longue"], botte: "sap" },
    { noms: ["Greatsword", "Épée à deux mains"], botte: "graze" },
    { noms: ["Warhammer", "Marteau de guerre"], botte: "push" },
    { noms: ["Maul", "Maillet d'armes"], botte: "topple" },
    { noms: ["Longbow", "Arc long"], botte: "slow" },
  ],
}));
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: () => 9 } }));

const { jouerTourDesPnj } = await import("./soloNpcTurns");
const supabase = {} as SupabaseClient<Database>;


const pj = (conditions: string[] = []): Ligne => ({ id: "p-pj", entity_id: "pj", label: "Ysolde", is_ally: true, initiative: 20, display_order: 0, hp_current: 20, hp_max: 20, ac: 13, conditions, pos_x: null, pos_y: null });
const garde = (conditions: string[] = []): Ligne => ({ id: "p-garde", entity_id: "garde", label: "le garde", is_ally: false, initiative: 10, display_order: 1, hp_current: 11, hp_max: 11, ac: 12, conditions, pos_x: null, pos_y: null });
const MAITRISE = { name: "Maîtrise des armes", text: "Le garde emploie la botte de ses armes." };
const jouer = () => jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });

beforeEach(() => {
  zone = "engaged";
  but = "vaincre";
  traits = [MAITRISE];
  epee = { name: "Épée longue", text: "Melee Attack Roll: +4, reach 1.5 m. Hit: 6 (1d8 + 2) slashing damage." };
  effetsEnBase = [];
  effetsPoses.length = 0;
  effetsRetires.length = 0;
  effetsAppliques = [];
  lignes = [pj(), garde()];
});

describe("V4-119 — les bottes d'armes au tour des PNJ", () => {
  it("avec le trait, l'épée longue touche : Sape sur le personnage", async () => {
    const faits = await jouer();
    expect(faits.join(" ")).toContain("Sape : Ysolde aura le désavantage à sa prochaine attaque.");
    expect(effetsAppliques).toContainEqual({ action: "apply_condition", who: "participant:p-pj", key: "botte:sap:p-garde:1" });
  });

  it("sans le trait, rien : les créatures 2024 n'ont pas de bottes", async () => {
    traits = [];
    const faits = await jouer();
    expect(faits.join(" ")).not.toContain("Sape");
    expect(effetsAppliques.some((e) => e.key?.startsWith("botte:"))).toBe(false);
  });

  it("une attaque qui ne nomme aucune arme (griffe) n'a pas de botte", async () => {
    epee = { name: "Griffe", text: "Melee Attack Roll: +4, reach 1.5 m. Hit: 6 (1d8 + 2) slashing damage." };
    const faits = await jouer();
    expect(faits.join(" ")).not.toMatch(/Sape|Poussée|Vexation/);
  });

  it("Ralentissement à l'arc long : la marque sur le personnage", async () => {
    epee = { name: "Arc long", text: "Ranged Attack Roll: +4, range 45/180 m. Hit: 6 (1d8 + 2) piercing damage." };
    const faits = await jouer();
    expect(faits.join(" ")).toContain("Ralentissement : la Vitesse de Ysolde baisse de 3 m.");
    expect(effetsAppliques).toContainEqual({ action: "apply_condition", who: "participant:p-pj", key: "botte:slow:p-garde:1" });
  });

  it("Poussée au marteau de guerre : le personnage recule hors du contact du garde", async () => {
    epee = { name: "Marteau de guerre", text: "Melee Attack Roll: +4, reach 1.5 m. Hit: 6 (1d8 + 2) bludgeoning damage." };
    const faits = await jouer();
    expect(faits.join(" ")).toContain("Poussée : Ysolde recule de 3 m.");
  });

  it("Renversement au maillet : le personnage sauvegarde (10 contre DD 8 + 2 + 2 = 12), raté : à terre", async () => {
    epee = { name: "Maillet d'armes", text: "Melee Attack Roll: +4, reach 1.5 m. Hit: 9 (2d6 + 2) bludgeoning damage." };
    // Assez de PV pour rester debout après le coup (le dé simulé fait 10 sur chaque dé de dégâts).
    lignes = [{ ...pj(), hp_current: 60, hp_max: 60 }, garde()];
    const faits = await jouer();
    expect(faits.join(" ")).toContain("Renversement : Ysolde rate sa sauvegarde de Constitution et tombe à terre.");
    expect(effetsAppliques).toContainEqual({ action: "apply_condition", who: "participant:p-pj", key: "prone" });
  });

  it("au début de son tour, sa Sape posée sur le personnage s'éteint", async () => {
    lignes = [pj(["botte:sap:p-garde:1"]), garde()];
    traits = [];
    await jouer();
    expect(effetsAppliques).toContainEqual({ action: "remove_condition", who: "participant:p-pj", key: "botte:sap:p-garde:1" });
  });
});

// V4-198 : le repos long des PNJ lit leur agenda complet.
vi.mock("@/src/server/repos/lifeAgenda", () => ({ listActiveAgenda: async () => [] }));
