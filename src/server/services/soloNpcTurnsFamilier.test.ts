import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";

/**
 * V4-138 — au tour solo, un PNJ qui touche le familier de l'occultiste ouvre la
 * fenêtre des dégâts du personnage (Engagement du maître des chaînes : la
 * Résistance par sa Réaction) ; à la reprise, les dégâts réduits tombent sur le
 * familier, pas sur le personnage. La base est simulée, le dé fait toujours 10.
 */

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/services/definitionsDEtats", async () => {
  const { SRD_CONDITION_EFFECTS } = await import("@/src/core/rules/etats");
  return { definitionsDEtatsDeLaCampagne: async () => SRD_CONDITION_EFFECTS, definitionsDEtatsDuRuleset: async () => SRD_CONDITION_EFFECTS };
});
vi.mock("@/src/server/services/debutDeTour", () => ({ debutDuTourDuPersonnage: async () => [] }));

type Ligne = { id: string; entity_id: string; label: string; is_ally: boolean; initiative: number; display_order: number; hp_current: number; hp_max: number; ac: number; conditions: string[]; pos_x: number | null; pos_y: number | null; resources_used?: Record<string, number> };
type Fiche = { speed?: string; traits: { name: string; text: string }[]; actions: { name: string; text: string }[]; legendary_actions: { name: string; text: string }[] };
let lignes: Ligne[] = [];
let fiches: Record<string, Fiche> = {};
let effetsAppliques: { action: string; who?: string; key?: string; amount?: number }[] = [];
const ecritures: { participantId: string; patch: { resourcesUsed?: Record<string, number> } }[] = [];

vi.mock("@/src/server/repos/sceneStates", () => ({
  getSceneState: async () => ({
    activeCombatId: "c1",
    locationId: "antre",
    present: lignes.filter((l) => l.entity_id !== "pj").map((l) => ({ entityId: l.entity_id, zone: l.entity_id === "chouette" ? "engaged" : "near", ...(l.entity_id === "chouette" ? { disposition: "familier" } : {}) })),
    familiers: { pj: { entityId: "chouette", forme: "owl" } },
    time: { day: 1, hour: 12, minute: 0 },
    combatMinds: { combatId: "c1", agresseurId: "pj", cibleId: "dragon", esprits: Object.fromEntries(lignes.filter((l) => !l.is_ally).map((l) => [l.entity_id, { but: "piller", protege: null, mod: 20, etat: "combat", testes: ["half_hp", "outnumbered", "ally_down"] }])) },
    ...(pauseStockee ? { npcEnPause: pauseStockee } : {}),
  }),
  putSceneState: async (_s: unknown, p: { state: { npcEnPause?: unknown } }) => {
    pauseStockee = p.state.npcEnPause;
  },
}));
/** V4-173 : la pause écrite par le tour (et relue à la reprise), et la réponse de la fenêtre sur les dégâts. */
let pauseStockee: unknown = undefined;
let fenetreOuverte = false;
let fenetres: (string | null)[] = [];
vi.mock("@/src/server/services/soloRollWindow", () => ({
  fenetreSurAttaqueDePnj: async () => ({ kind: "continue", touche: true }),
  fenetreSurDegatsDePnj: async (_s: unknown, p: { degats: number; familier?: string }) => {
    fenetres.push(p.familier ?? null);
    if (!fenetreOuverte) return { kind: "continue", degats: p.degats, names: null };
    fenetreOuverte = false;
    return { kind: "window", windowId: "w1" };
  },
}));
vi.mock("@/src/server/repos/combats", () => ({
  getCombatById: async () => ({ id: "c1", status: "running", round: 2 }),
  listCombatParticipants: async () => lignes,
  updateCombat: async () => undefined,
  updateCombatParticipant: async () => ({}),
  deleteCombatParticipant: async () => undefined,
}));
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypeForEntities: async (_s: unknown, ids: string[], type: string) =>
    ids.filter((id) => type === "statblock" && fiches[id]).map((id) => ({
      entity_id: id,
      data: {
        __v: 1, size: "Huge", creature_type: "Dragon", ac: { value: 19 }, hp: { value: 256 }, speed: "12 m",
        abilities: { str: 27, dex: 10, con: 25, int: 16, wis: 13, cha: 23 }, reactions: [], ...fiches[id],
      },
    })),
  updateBlockWithVersionCheck: async () => true,
}));
/** V4-138 : une cour de 30 × 10 m, sans meuble, pour le familier qui rejoint l'ennemi. */
const cour = { width: 30, depth: 10, exits: [], furniture: [], unplaced: [] };
let surLePlan = false;
vi.mock("@/src/server/services/scenePlan", () => ({ planDeLaPiece: async () => (surLePlan ? { plan: cour } : null) }));
vi.mock("@/src/server/services/combats", () => ({
  orderParticipants: (rows: Ligne[]) => [...rows].sort((a, b) => b.initiative - a.initiative),
  endCombat: async () => undefined,
  patchCombatParticipant: async (_s: unknown, p: { participantId: string; patch: { resourcesUsed?: Record<string, number> } }) => {
    ecritures.push(p);
  },
}));
vi.mock("@/src/server/services/targetedRoll", () => ({
  applyResolvedEffects: async (_s: unknown, p: { effects: typeof effetsAppliques }) => {
    effetsAppliques.push(...p.effects);
    return { changes: [] };
  },
}));
vi.mock("@/src/server/services/characterActions", () => ({
  resolveCharacterActionContext: async () => ({
    sheet: {
      proficiencyBonus: 2,
      abilities: Object.fromEntries(["str", "dex", "con", "int", "wis", "cha"].map((c) => [c, { mod: 0 }])),
      concentrationKept: [], features: [], savingThrows: Object.fromEntries(["str", "dex", "con", "int", "wis", "cha"].map((c) => [c, { mod: 0 }])),
      passives: { perception: { value: 10 } },
      situationalModifiers: [],
    },
  }),
}));
vi.mock("@/src/server/services/sessions", () => ({ getOrOpenSessionForCampaign: async () => "s1" }));
vi.mock("@/src/server/repos/sessions", () => ({ insertSessionEvent: async () => ({ id: "e1" }), nextEventSeq: async () => 1 }));
vi.mock("@/src/server/repos/activeEffects", () => ({ listFeatureEffectsForBearers: async () => [], insertFeatureEffect: async () => undefined, deleteFeatureEffect: async () => undefined }));
vi.mock("@/src/server/services/runtimeState", () => ({ getEntityRuntimeState: async () => ({ concentration: null }), applyRuntimeStateChange: async () => undefined }));
vi.mock("@/src/server/services/effectExpiry", () => ({ expireFeatureEffects: async () => [] }));
vi.mock("@/src/server/services/repeatSaves", () => ({ rollRepeatSavesAtTurnEnd: async () => [] }));
vi.mock("@/src/server/services/concentrationDesPnj", () => ({ jetsDeConcentration: async () => [] }));
vi.mock("@/src/server/services/tableSettings", () => ({ readTableSettings: async () => "not_found" }));
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: () => 9 } }));
vi.mock("@/src/server/repos/entityFacetDiscoveries", async (orig) => ({ ...(await orig<object>()), listFacetDiscoveries: async () => new Map(), insertFacetDiscoveries: async () => undefined }));
vi.mock("@/src/server/services/npcSpellCasting", async (orig) => ({
  ...(await orig<object>()),
  // La Boule de feu du SRD, telle que la fiche de règle la donne (sauvegarde de Dextérité, 8d6 feu, la moitié sur une réussite).
  chargerSortsDesPnj: async () =>
    new Map([
      [
        "fireball",
        {
          key: "fireball", nom: "Boule de feu", niveau: 3, genre: "save", sauvegarde: { caracteristique: "dex", surReussite: "half" }, typeDegats: "fire", impose: false, scaling: undefined, zone: null, composantes: ["V", "S"],
          effets: { __v: 2, targets: { kind: "creature" }, effects: [{ action: "saving_throw", who: "target", ability: "dex", dc: { op: "num", value: 15 }, on_fail: [{ action: "deal_damage", who: "target", amount: { op: "dice", count: 8, faces: 6 }, damage_type: "fire" }], on_success: [{ action: "deal_damage", who: "target", amount: { op: "dice", count: 8, faces: 6 }, damage_type: "fire", half: true }] }], durable_effects: [], variants: null },
        },
      ],
    ]),
}));

const { jouerTourDesPnj } = await import("./soloNpcTurns");
const supabase = {} as SupabaseClient<Database>;

const SCIMITAR = { name: "Scimitar", text: "Melee Attack Roll: +4, reach 5 ft. Hit: 5 (1d6 + 2) Slashing damage." };
const pj = (): Ligne => ({ id: "p-pj", entity_id: "pj", label: "Ysolde", is_ally: true, initiative: 20, display_order: 0, hp_current: 40, hp_max: 40, ac: 13, conditions: [], pos_x: null, pos_y: null });
const chouette = (): Ligne => ({ id: "p-chouette", entity_id: "chouette", label: "Grisaille", is_ally: true, initiative: 15, display_order: 1, hp_current: 1, hp_max: 1, ac: 11, conditions: [], pos_x: null, pos_y: null });
const gobelin = (): Ligne => ({ id: "p-gob", entity_id: "gob", label: "le gobelin", is_ally: false, initiative: 5, display_order: 2, hp_current: 7, hp_max: 7, ac: 12, conditions: [], pos_x: null, pos_y: null });

beforeEach(() => {
  fiches = { gob: { traits: [], actions: [SCIMITAR], legendary_actions: [] } };
  lignes = [pj(), chouette(), gobelin()];
  effetsAppliques = [];
  fenetres = [];
  pauseStockee = undefined;
  fenetreOuverte = false;
  surLePlan = false;
});

describe("V4-138 — le familier touché en solo", () => {
  it("le coup sur le familier ouvre la fenêtre des dégâts pour son maître, au nom du familier", async () => {
    await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    expect(fenetres).toEqual(["chouette"]);
  });

  it("le tour attend ; à la reprise, les dégâts réduits tombent sur le familier", async () => {
    fenetreOuverte = true;
    await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    expect(pauseStockee).toMatchObject({ pnjParticipantId: "p-gob", surLesDegats: true, cibleId: "p-chouette" });
    effetsAppliques = [];
    const apres = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj", reprise: { pnjParticipantId: "p-gob", touche: true, bonusCaPj: 0, degats: 3 } });
    expect(apres.join(" ")).toMatch(/Dégâts : 3 .*\(\d+ avant la réaction\)/);
    const degats = effetsAppliques.filter((e) => e.action === "deal_damage");
    expect(degats.map((e) => e.who)).toEqual(["participant:p-chouette"]);
  });

  describe("sur le plan", () => {
    const placer = (chouetteVitesse: string) => {
      surLePlan = true;
      fiches.chouette = { speed: chouetteVitesse, traits: [], actions: [], legendary_actions: [] };
      lignes = [{ ...pj(), pos_x: 2, pos_y: 2 }, { ...chouette(), pos_x: 3, pos_y: 2 }, { ...gobelin(), pos_x: 20, pos_y: 2 }];
    };

    it("la chouette vole et rejoint le gobelin (18 m) et aide son maître", async () => {
      placer("1,5 m, vol 18 m");
      const faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
      expect(faits.join(" ")).toMatch(/Grisaille vole et rejoint le gobelin \(\d+(,\d)? m\)/);
      expect(faits.join(" ")).toMatch(/Grisaille .*aide/i);
    });

    it("trop lente, elle approche sans aider", async () => {
      placer("1,5 m");
      const faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
      expect(faits.join(" ")).toMatch(/Grisaille file vers le gobelin \(1(,\d)? m\) sans l'atteindre/);
      expect(faits.join(" ")).not.toMatch(/Grisaille .*aide/i);
    });
  });
});

// V4-198 : le repos long des PNJ lit leur agenda complet.
vi.mock("@/src/server/repos/lifeAgenda", () => ({ listActiveAgenda: async () => [] }));
