import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";

/**
 * V4-126 — Réflexes de voleur en solo : au round 1, un Voleur de niveau 17 à
 * l'Initiative 18 joue à 18 puis à 8 ; à partir du round 2, une seule fois.
 * La base est simulée, le dé fait toujours 10.
 */

// V4-124 : les états du ruleset, sans base : ceux du SRD.
vi.mock("@/src/server/services/definitionsDEtats", async () => {
  const { SRD_CONDITION_EFFECTS } = await import("@/src/core/rules/etats");
  return { definitionsDEtatsDeLaCampagne: async () => SRD_CONDITION_EFFECTS, definitionsDEtatsDuRuleset: async () => SRD_CONDITION_EFFECTS };
});
vi.mock("server-only", () => ({}));
vi.mock("@/src/server/services/debutDeTour", () => ({ debutDuTourDuPersonnage: async () => [] }));

type Ligne = { turn_usage?: unknown; id: string; entity_id: string; label: string; is_ally: boolean; initiative: number; display_order: number; hp_current: number; hp_max: number; ac: number; conditions: string[]; pos_x: null; pos_y: null; stealth_total?: number | null };
let lignes: Ligne[] = [];
let zone: "engaged" | "near" = "engaged";
let but: "arreter" | "survivre" | "vaincre" = "vaincre";
let traits: { name: string; text: string }[] = [];
let decalage = 10;
const epee = { name: "Épée longue", text: "Melee Attack Roll: +4, reach 1.5 m. Hit: 6 (1d8 + 2) slashing damage." };
let effetsEnBase: { id: string; entity_id: null; combat_participant_id: string; source_key: string; payload: unknown; duration?: unknown }[] = [];
const effetsPoses: { bearer: unknown; payload: unknown }[] = [];
const effetsRetires: string[] = [];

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
let round = 1;
const rounds: number[] = [];
const comptes: { id: string; turnUsage: unknown }[] = [];
vi.mock("@/src/server/repos/combats", () => ({
  getCombatById: async () => ({ id: "c1", status: "running", round, turn_index: 0 }),
  listCombatParticipants: async () => lignes,
  updateCombat: async (_s: unknown, _id: string, p: { round: number }) => {
    rounds.push(p.round);
  },
  updateCombatParticipant: async (_s: unknown, id: string, p: { turnUsage?: unknown }) => {
    if (p.turnUsage !== undefined) comptes.push({ id, turnUsage: p.turnUsage });
    return {};
  },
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
  applyResolvedEffects: async () => ({ changes: [] }),
}));
/** La fiche du personnage : Force +0, maîtrise +2 (DD de lutte 10), sauvegardes à +0. */
vi.mock("@/src/server/services/characterActions", () => ({
  resolveCharacterActionContext: async () => ({
    sheet: {
      proficiencyBonus: 2,
      abilities: Object.fromEntries(["str", "dex", "con", "int", "wis", "cha"].map((c) => [c, { mod: 0 }])),
      savingThrows: Object.fromEntries(["str", "dex", "con", "int", "wis", "cha"].map((c) => [c, { mod: 0 }])),
      secondTurnOffset: decalage,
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
const decomptes: unknown[] = [];
vi.mock("@/src/server/services/effectExpiry", () => ({
  expireFeatureEffects: async (_s: unknown, p: { events: unknown[] }) => {
    decomptes.push(p.events);
    return [];
  },
}));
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

const pnj = (id: string, label: string, initiative: number, ordre: number): Ligne => ({ id: `p-${id}`, entity_id: id, label, is_ally: false, initiative, display_order: ordre, hp_current: 50, hp_max: 50, ac: 25, conditions: [], pos_x: null, pos_y: null });
const nyx = (turnUsage?: unknown): Ligne => ({ id: "p-pj", entity_id: "pj", label: "Nyx", is_ally: true, initiative: 18, display_order: 0, hp_current: 120, hp_max: 120, ac: 30, conditions: [], pos_x: null, pos_y: null, ...(turnUsage ? { turn_usage: turnUsage } : {}) });
const jouer = () => jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
const quiAttaque = (faits: string[]) => ["l'ogre", "le gobelin", "le loup"].filter((n) => faits.some((f) => f.startsWith(n) || f.includes(`${n} `)));

beforeEach(() => {
  zone = "engaged";
  but = "vaincre";
  traits = [];
  decalage = 10;
  round = 1;
  rounds.length = 0;
  comptes.length = 0;
  effetsEnBase = [];
  effetsPoses.length = 0;
  effetsRetires.length = 0;
  decomptes.length = 0;
});

describe("V4-126 — Réflexes de voleur en solo", () => {
  const autres = () => [pnj("ogre", "l'ogre", 12, 1), pnj("gobelin", "le gobelin", 9, 2), pnj("loup", "le loup", 5, 3)];

  it("round 1, fin du premier tour : seuls l'ogre (12) et le gobelin (9) jouent ; le round reste 1 et le second tour s'ouvre", async () => {
    lignes = [nyx({ reaction_at: "1:1", once: { "rogue-sneak-attack:sneak": "1:0" }, budget: { at: "1:0", action: 0, bonus: 1, attacks: 0, extraNotMagic: 0, gestures: 1 } }), ...autres()];
    const faits = await jouer();
    expect(quiAttaque(faits)).toEqual(["l'ogre", "le gobelin"]);
    expect(faits).toContain("Nyx joue un second tour (Réflexes de voleur).");
    expect(rounds).toEqual([]);
    const compte = comptes.find((c) => c.id === "p-pj")?.turnUsage as { budget?: unknown; reaction_at: unknown; once: Record<string, string> };
    expect(compte.budget).toBeUndefined();
    expect(compte.reaction_at).toBeNull();
    expect(compte.once["rogue-sneak-attack:sneak"]).toBe("1:-1");
    expect(compte.once["thief-thiefs-reflexes:second_turn"]).toBe("1|8");
  });

  it("les durées posées par le Voleur ne se décomptent qu'une fois au round 1 : pas avant son second tour", async () => {
    effetsEnBase = [{ id: "e1", entity_id: null, combat_participant_id: "p-ogre", source_key: "x", payload: { source: "pj" }, duration: { remainingRounds: 10 } }];
    lignes = [nyx(), ...autres()];
    await jouer();
    expect(decomptes).toEqual([]);
    lignes = [nyx({ reaction_at: null, once: { "thief-thiefs-reflexes:second_turn": "1|8" } }), ...autres()];
    await jouer();
    expect(decomptes).toEqual([[{ kind: "turn_start", actor: "pj" }]]);
  });

  it("round 1, fin du second tour : le loup (5) joue, puis le round passe à 2", async () => {
    lignes = [nyx({ reaction_at: null, once: { "thief-thiefs-reflexes:second_turn": "1|8" } }), ...autres()];
    const faits = await jouer();
    expect(quiAttaque(faits)).toEqual(["le loup"]);
    expect(faits.join(" ")).not.toContain("second tour");
    expect(rounds).toEqual([2]);
  });

  it("round 2 : un seul tour, tous jouent", async () => {
    round = 2;
    lignes = [nyx({ reaction_at: null, once: { "thief-thiefs-reflexes:second_turn": "1|8" } }), ...autres()];
    const faits = await jouer();
    expect(quiAttaque(faits)).toEqual(["l'ogre", "le gobelin", "le loup"]);
    expect(rounds).toEqual([3]);
  });

  it("sans la règle (décalage 0), le round 1 se joue d'un trait", async () => {
    decalage = 0;
    lignes = [nyx(), ...autres()];
    const faits = await jouer();
    expect(quiAttaque(faits)).toEqual(["l'ogre", "le gobelin", "le loup"]);
    expect(rounds).toEqual([2]);
  });

  it("personne entre 18 et 8 : le second tour s'ouvre aussitôt, sans tour de PNJ", async () => {
    lignes = [nyx(), pnj("loup", "le loup", 5, 1)];
    const faits = await jouer();
    expect(quiAttaque(faits)).toEqual([]);
    expect(faits).toContain("Nyx joue un second tour (Réflexes de voleur).");
    expect(rounds).toEqual([]);
  });
});

// V4-198 : le repos long des PNJ lit leur agenda complet.
vi.mock("@/src/server/repos/lifeAgenda", () => ({ listActiveAgenda: async () => [] }));
