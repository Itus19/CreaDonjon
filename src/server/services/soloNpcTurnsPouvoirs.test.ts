import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { ConvoqueEnScene } from "@/src/core/rules/scene";
import { effectToRow } from "@/src/core/rules/durableEffects";
import { passifsDuConvoque } from "@/src/core/rules/pouvoirsDuConvoque";
import { zDurableEffect } from "@/src/core/schemas/rule-blocks/effectVocabulary";

/**
 * V4-258 — les pouvoirs des créatures convoquées au tour des PNJ : auras, brûlure à la touche, suites d'une touche,
 * riposte, soin, explosion à la chute, traits lus par leur nom ; par zones, puis sur un plan. La base est simulée, les
 * fiches sont inventées, le dé fait toujours 10.
 */

type Ligne = { id: string; entity_id: string | null; label: string; is_ally: boolean; initiative: number; display_order: number; hp_current: number; hp_max: number; ac: number; conditions: string[]; pos_x: number | null; pos_y: number | null; temp_hp?: number };
let lignes: Ligne[] = [];
const zone: "engaged" | "near" = "engaged";
const but = "vaincre";
let effetsEnBase: Record<string, unknown>[] = [];
let plan: Record<string, unknown> | null = null;
const effetsPoses: Record<string, unknown>[] = [];
const effetsRetires: string[] = [];
let effetsAppliques: { action: string; who?: string; key?: string }[] = [];
let convoques: ConvoqueEnScene[] = [];
const supprimees: string[] = [];

// V4-124 : les états du ruleset, sans base : ceux du SRD.
vi.mock("@/src/server/services/definitionsDEtats", async () => {
  const { SRD_CONDITION_EFFECTS } = await import("@/src/core/rules/etats");
  return { definitionsDEtatsDeLaCampagne: async () => SRD_CONDITION_EFFECTS, definitionsDEtatsDuRuleset: async () => SRD_CONDITION_EFFECTS };
});
vi.mock("server-only", () => ({}));
vi.mock("@/src/server/services/debutDeTour", () => ({ debutDuTourDuPersonnage: async () => [] }));

vi.mock("@/src/server/repos/sceneStates", () => ({
  getSceneState: async () => ({
    activeCombatId: "c1",
    locationId: "cour",
    present: lignes.filter((l) => !l.is_ally && l.entity_id).map((l) => ({ entityId: l.entity_id, zone })),
    time: { day: 1, hour: 12, minute: 0 },
    combatMinds: { combatId: "c1", agresseurId: "pj", cibleId: "garde", esprits: Object.fromEntries(lignes.filter((l) => !l.is_ally && l.entity_id).map((l) => [l.entity_id, { but, protege: null, mod: 0, etat: "combat", testes: ["half_hp", "outnumbered", "ally_down"] }])) },
    convoques,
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
  getActiveCombatForCampaign: async () => null,
  getCombatById: async () => ({ id: "c1", status: "running", round: 1 }),
  listCombatParticipants: async () => lignes,
  updateCombat: async () => undefined,
  updateCombatParticipant: async () => ({}),
  deleteCombatParticipant: async (_s: unknown, id: string) => {
    supprimees.push(id);
  },
}));
const epee = { name: "Épée", text: "Melee Attack Roll: +4, reach 1.5 m. Hit: 5 (1d6 + 2) slashing damage." };
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypeForEntities: async (_s: unknown, ids: string[]) =>
    ids.filter((id) => id !== "pj" && id !== null).map((id) => ({
      entity_id: id,
      data: {
        __v: 1, size: "Medium", creature_type: "Humanoid", ac: { value: 12 }, hp: { value: 11 }, speed: "9 m",
        abilities: { str: 12, dex: 12, con: 12, int: 10, wis: 10, cha: 10 }, traits: [], actions: [epee], reactions: [], legendary_actions: [],
      },
    })),
  updateBlockWithVersionCheck: async () => true,
}));
vi.mock("@/src/server/services/scenePlan", () => ({ planDeLaPiece: async () => (plan ? { plan, spaceKey: "salle", exposure: "interieur" } : null) }));
vi.mock("@/src/server/services/combats", () => ({
  orderParticipants: (rows: Ligne[]) => [...rows].sort((a, b) => b.initiative - a.initiative),
  endCombat: async () => undefined,
  patchCombatParticipant: async () => undefined,
  journalCombatEvent: async () => undefined,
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
  insertFeatureEffect: async (_s: unknown, p: Record<string, unknown>) => {
    effetsPoses.push(p);
  },
  deleteFeatureEffect: async (_s: unknown, id: string) => {
    effetsRetires.push(id);
  },
}));
vi.mock("@/src/server/services/runtimeState", () => ({ getEntityRuntimeState: async () => ({ concentration: null, hp: { current: 0, max: 20, temp: 0 }, deathSaves: { success: 0, fail: 0 }, death_saves: { success: 0, fail: 0 }, resources: {} }), applyRuntimeStateChange: async () => undefined }));
vi.mock("@/src/server/services/effectExpiry", () => ({ expireFeatureEffects: async () => [], finirApresUneAction: async () => undefined }));
vi.mock("@/src/server/services/repeatSaves", () => ({ rollRepeatSavesAtTurnEnd: async () => [] }));
vi.mock("@/src/server/services/concentrationDesPnj", () => ({ jetsDeConcentration: async () => [] }));
/** Un dé qui fait toujours 10. */
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: () => 9 } }));

const { jouerTourDesPnj } = await import("./soloNpcTurns");
const supabase = {} as SupabaseClient<Database>;

const pj: Ligne = { id: "p-pj", entity_id: "pj", label: "Ysolde", is_ally: true, initiative: 20, display_order: 0, hp_current: 20, hp_max: 20, ac: 13, conditions: [], pos_x: null, pos_y: null };
const esprit = (hp = 60): Ligne => ({ id: "p-esprit", entity_id: null, label: "Esprit", is_ally: true, initiative: 20, display_order: 0.5, hp_current: hp, hp_max: 60, ac: 20, conditions: [], pos_x: null, pos_y: null });
const garde: Ligne = { id: "p-garde", entity_id: "garde", label: "le garde", is_ally: false, initiative: 10, display_order: 1, hp_current: 100, hp_max: 100, ac: 12, conditions: [], pos_x: null, pos_y: null };
const griffe = { name: "Griffe (spectrale)", melee: true, ranged: false, attackBonus: 8, damage: [{ count: 1, faces: 6, bonus: 2, type: "cold" }] };
const convoque = (plus: Partial<ConvoqueEnScene> = {}): ConvoqueEnScene => ({ combatId: "c1", participantId: "p-esprit", maitreId: "pj", noms: ["Esprit"], attaques: [griffe], parTour: 1, ordre: { cibleId: "p-garde" }, ...plus });
/** Un effet à zone porté par l'esprit, tel qu'il est écrit à la convocation. */
const zoneDeLEsprit = (id: string, coup: Record<string, unknown>, metres = 3) => {
  const [p] = passifsDuConvoque([{ name: id, passive: [zDurableEffect.parse({ id, label: { fr: id }, conditions: [], modifiers: [], duration: { unit: "permanent" }, concentration: false, ends_on: [], token: null, zone: { area: { shape: "emanation", size: metres, origin: "self" }, anchor: "bearer", affects: "all", spare_chosen: true, hits: [coup] } })] }], { bearer: "participant:p-esprit", refs: { spell_save_dc: 14 }, epargnes: ["pj"], round: 1 });
  const r = effectToRow(p!.effet, p!.cle);
  return { id: `e-${id}`, entity_id: null, combat_participant_id: "p-esprit", kind: "feature", ...r };
};
const jouer = () => jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });

beforeEach(() => {
  effetsPoses.length = 0;
  effetsRetires.length = 0;
  supprimees.length = 0;
  effetsAppliques = [];
  effetsEnBase = [];
  plan = null;
});


describe("V4-258 — sans plan", () => {
  const poison = { when: ["turn_start"], save: { ability: "con", dc: { op: "ref", name: "spell_save_dc" } }, conditions: ["poisoned"], hold: { until_next_turn_start: true } };

  it("l'aura de l'esprit frappe sa cible au début de son tour, et l'état tient jusqu'à son tour suivant", async () => {
    lignes = [pj, esprit(), garde];
    convoques = [convoque()];
    effetsEnBase = [zoneDeLEsprit("miasme", poison)];
    const faits = await jouer();
    expect(faits.join(" ")).toContain("le garde débute son tour dans miasme : sauvegarde de Constitution 11 contre DD 14, ratée");
    expect(effetsAppliques).toContainEqual({ action: "apply_condition", who: "participant:p-garde", key: "poisoned" });
    expect(effetsPoses[0]).toMatchObject({ bearer: { participantId: "p-garde" }, duration: { remainingRounds: 1 } });
  });

  it("qui frappe l'esprit au corps à corps brûle", async () => {
    lignes = [{ ...pj, hp_current: 0 }, esprit(), garde];
    convoques = [convoque()];
    effetsEnBase = [zoneDeLEsprit("braise", { when: ["touched"], damage: { amount: { op: "dice", count: 1, faces: 10 }, damage_type: "fire" } })];
    const faits = await jouer();
    expect(faits.some((f) => f.startsWith("le garde attaque Esprit avec Épée"))).toBe(true);
    // CA 20, +4 et le dé à 10 : raté, donc rien ; puis touché.
    expect(faits.some((f) => f.startsWith("braise"))).toBe(false);
    lignes = [{ ...pj, hp_current: 0 }, { ...esprit(), ac: 10 }, garde];
    expect(await jouer()).toContain("braise : le garde subit 10 dégâts de feu.");
  });

  it("la touche Effraie, et ne Paralyse que qui est déjà Empoisonné", async () => {
    const riders: ConvoqueEnScene["attaques"] = [{ ...griffe, cavaliers: [{ kind: "condition", condition: "paralyzed", siEtat: "poisoned" }] }];
    lignes = [pj, esprit(), garde];
    convoques = [convoque({ attaques: riders })];
    await jouer();
    expect(effetsAppliques.some((e) => e.key === "paralyzed")).toBe(false);
    lignes = [pj, esprit(), { ...garde, conditions: ["poisoned"] }];
    const faits = await jouer();
    expect(faits).toContain("Griffe : le garde est paralysé jusqu'à la fin de son prochain tour.");
    expect(effetsPoses.at(-1)).toMatchObject({ bearer: { participantId: "p-garde" }, duration: { untilTurnEnd: { actor: "participant:p-garde", left: 1 } } });
    expect(faits.some((f) => f.startsWith("le garde attaque"))).toBe(false);
  });

  it("les PV temporaires vont à qui en a le plus besoin", async () => {
    lignes = [{ ...pj, hp_current: 5 }, esprit(), garde];
    convoques = [convoque({ attaques: [{ ...griffe, cavaliers: [{ kind: "temp_hp", count: 1, faces: 10, bonus: 0, metres: 3 }] }] })];
    expect(await jouer()).toContain("Griffe : Ysolde reçoit 10 PV temporaires.");
    expect(effetsAppliques).toContainEqual({ action: "temp_hp", who: "participant:p-pj", amount: 10 });
  });

  it("blessé au contact, il rend le coup, une fois par round", async () => {
    lignes = [{ ...pj, hp_current: 0 }, { ...esprit(), ac: 10 }, garde, { ...garde, id: "p-garde2", entity_id: "garde2", label: "le sergent", display_order: 2 }];
    convoques = [convoque({ riposte: { nom: "Colère", attaque: "Griffe", part: 0.5 } })];
    const faits = await jouer();
    expect(faits.filter((f) => f.startsWith("Esprit réagit (Colère) et frappe le"))).toHaveLength(1);
      });

  it("son soin prend la place de ses attaques, une fois, quand un allié est à la moitié de ses PV", async () => {
    const soin = { kind: "soin" as const, nom: "Baume", cle: "convoque:baume", count: 2, faces: 8, bonus: 4, portee: 1.5, action: true as const };
    lignes = [{ ...pj, hp_current: 8 }, esprit(), garde];
    convoques = [convoque({ bonus: [soin] })];
    const faits = await jouer();
    expect(faits).toContain("Esprit pose son Baume sur Ysolde (son action) : 24 points de vie rendus.");
    expect(faits.some((f) => f.startsWith("Esprit attaque"))).toBe(false);
    lignes = [pj, esprit(), garde];
    expect((await jouer()).some((f) => f.startsWith("Esprit attaque"))).toBe(true);
  });

  it("à 0 PV, il explose une fois sur qui le combattait, et l'effet est retiré d'abord", async () => {
    lignes = [{ ...pj, hp_current: 0 }, { ...esprit(3), ac: 10 }, garde];
    convoques = [convoque()];
    effetsEnBase = [zoneDeLEsprit("agonie", { when: ["vanish"], save: { ability: "dex", dc: { op: "ref", name: "spell_save_dc" }, half_on_success: true }, damage: { amount: { op: "dice", count: 2, faces: 10 }, damage_type: "fire" } })];
    const faits = await jouer();
    expect(faits.filter((f) => f === "Esprit tombe : agonie.")).toHaveLength(1);
    expect(faits.some((f) => f.startsWith("le garde est pris par agonie : sauvegarde de Dextérité 11 contre DD 14, ratée, 20 dégâts de feu"))).toBe(true);
    expect(effetsRetires).toContain("e-agonie");
    expect(supprimees).toEqual(["p-esprit"]);
  });
});

describe("V4-258 — sur le plan", () => {
  beforeEach(() => {
    plan = { width: 12, depth: 8, doors: [], furniture: [] };
  });
  const place = <T extends Ligne>(l: T, x: number, y: number): T => ({ ...l, pos_x: x, pos_y: y });

  it("il rejoint sa cible avant de la frapper ; trop loin, il avance sans frapper", async () => {
    lignes = [place(pj, 0.5, 7.5), place(esprit(), 1, 1), place(garde, 7, 1)];
    convoques = [convoque({ vitesse: { metres: 9 } })];
    const faits = await jouer();
    expect(faits.some((f) => f.startsWith("Esprit rejoint le garde ("))).toBe(true);
    expect(faits.some((f) => f.startsWith("Esprit attaque le garde"))).toBe(true);
    lignes = [place(pj, 0.5, 7.5), place(esprit(), 1, 1), place(garde, 11, 1)];
    convoques = [convoque({ vitesse: { metres: 3 } })];
    const loin = await jouer();
    expect(loin.some((f) => /^Esprit avance vers le garde \(.*\) sans l'atteindre\.$/.test(f))).toBe(true);
    expect(loin.some((f) => f.startsWith("Esprit attaque"))).toBe(false);
  });

  it("la Tactique de meute de ses traits lui donne l'avantage, un allié au contact de sa cible", async () => {
    lignes = [place(pj, 7, 2), place(esprit(), 6, 1), place(garde, 7, 1)];
    convoques = [convoque({ traits: ["Tactique de meute"] })];
    expect((await jouer()).some((f) => f.startsWith("Esprit attaque") && f.includes("Tactique de meute : avantage"))).toBe(true);
  });

  it("l'explosion ne prend que qui est assez près", async () => {
    lignes = [place({ ...pj, hp_current: 0 }, 0.5, 7.5), place(esprit(0), 6, 1), place(garde, 7, 1), place({ ...garde, id: "p-loin", entity_id: "garde2", label: "le sergent", display_order: 2 }, 11.5, 7.5)];
    convoques = [convoque()];
    effetsEnBase = [zoneDeLEsprit("agonie", { when: ["vanish"], damage: { amount: { op: "dice", count: 2, faces: 10 }, damage_type: "fire" } })];
    const faits = await jouer();
    expect(faits.some((f) => f.startsWith("le garde est pris par agonie"))).toBe(true);
    expect(faits.some((f) => f.startsWith("le sergent est pris"))).toBe(false);
  });

  it("blessé, il se sert de la téléportation de sa touche pour se mettre à l'écart", async () => {
    lignes = [place(pj, 0.5, 7.5), place(esprit(20), 6, 1), place(garde, 7, 1)];
    convoques = [convoque({ attaques: [{ ...griffe, cavaliers: [{ kind: "teleport", metres: 9 }] }] })];
    expect((await jouer()).some((f) => /^Esprit se téléporte à l'écart \(Griffe, /.test(f))).toBe(true);
  });
});

// V4-198 : le repos long des PNJ lit leur agenda complet.
vi.mock("@/src/server/repos/lifeAgenda", () => ({ listActiveAgenda: async () => [] }));
