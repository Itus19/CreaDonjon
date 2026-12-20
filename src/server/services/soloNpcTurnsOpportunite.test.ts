import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";

/**
 * V4-65 (esquisse B) — un PNJ qui perd courage au contact du personnage fuit
 * son allonge : le tour des PNJ s'arrête et offre au personnage l'attaque
 * d'opportunité (la carte du fil) ; la reprise achève la fuite. La base est
 * simulée ; le moral se joue pour de vrai (dé fixé à 10, modificateur −5).
 */

// V4-124 : les états du ruleset, sans base : ceux du SRD.
vi.mock("@/src/server/services/definitionsDEtats", async () => {
  const { SRD_CONDITION_EFFECTS } = await import("@/src/core/rules/etats");
  return { definitionsDEtatsDeLaCampagne: async () => SRD_CONDITION_EFFECTS, definitionsDEtatsDuRuleset: async () => SRD_CONDITION_EFFECTS };
});
vi.mock("server-only", () => ({}));

type Ligne = { id: string; entity_id: string; label: string; is_ally: boolean; initiative: number; display_order: number; hp_current: number; hp_max: number; ac: number; conditions: string[]; pos_x: null; pos_y: null; turn_usage: unknown };
let lignes: Ligne[] = [];
let zone: "engaged" | "near" = "engaged";
let enPause: Record<string, unknown> | undefined;
const scenesEcrites: Record<string, unknown>[] = [];
const evenements: Record<string, unknown>[] = [];
let roundsAvances = 0;

vi.mock("@/src/server/repos/sceneStates", () => ({
  getSceneState: async () => ({
    activeCombatId: "c1",
    locationId: "cour",
    present: [{ entityId: "brigand", zone }],
    time: { day: 1, hour: 12, minute: 0 },
    combatMinds: { combatId: "c1", agresseurId: "pj", cibleId: "brigand", esprits: { brigand: { but: "vaincre", protege: null, mod: -5, etat: "combat", testes: [] } } },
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
  getCombatById: async () => ({ id: "c1", status: "running", round: 2, turn_index: 0 }),
  listCombatParticipants: async () => lignes,
  updateCombat: async () => {
    roundsAvances += 1;
  },
  updateCombatParticipant: async () => ({}),
}));
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypeForEntities: async (_s: unknown, ids: string[]) =>
    ids.filter((id) => id === "brigand").map((id) => ({
      entity_id: id,
      data: {
        __v: 1, size: "medium", creature_type: "humanoïde", ac: { value: 12 }, hp: { value: 11 }, speed: "9 m",
        abilities: { str: 12, dex: 12, con: 12, int: 10, wis: 10, cha: 10 }, traits: [], reactions: [], legendary_actions: [],
        actions: [{ name: "Épée", text: "Melee Attack Roll: +4, reach 5 ft. Hit: 5 (1d6 + 2) slashing damage." }],
      },
    })),
}));
vi.mock("@/src/server/services/scenePlan", () => ({ planDeLaPiece: async () => null }));
vi.mock("@/src/server/services/combats", () => ({
  orderParticipants: (rows: Ligne[]) => [...rows].sort((a, b) => b.initiative - a.initiative),
  endCombat: async () => undefined,
  patchCombatParticipant: async () => undefined,
}));
vi.mock("@/src/server/services/targetedRoll", () => ({ applyResolvedEffects: async () => ({ changes: [] }) }));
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
// V4-197 : un ennemi qui finit son tour au contact fait lire la fiche du personnage (Déplacement exaltant) ; ici, sans fiche.
vi.mock("@/src/server/services/characterActions", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/src/server/services/characterActions")>()), resolveCharacterActionContext: async () => null }));

const { jouerTourDesPnj } = await import("./soloNpcTurns");
const supabase = {} as SupabaseClient<Database>;

const pj = (turn_usage: unknown = { reaction_at: null, once: {} }): Ligne => ({ id: "l-pj", entity_id: "pj", label: "Ysolde", is_ally: true, initiative: 20, display_order: 0, hp_current: 20, hp_max: 20, ac: 13, conditions: [], pos_x: null, pos_y: null, turn_usage });
const brigand = (hp = 5): Ligne => ({ id: "l-b", entity_id: "brigand", label: "le brigand", is_ally: false, initiative: 10, display_order: 1, hp_current: hp, hp_max: 11, ac: 12, conditions: [], pos_x: null, pos_y: null, turn_usage: { reaction_at: null, once: {} } });
const jouer = (reprise?: Parameters<typeof jouerTourDesPnj>[1]["reprise"]) => jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj", ...(reprise ? { reprise } : {}) });

beforeEach(() => {
  lignes = [pj(), brigand()];
  zone = "engaged";
  enPause = undefined;
  scenesEcrites.length = 0;
  evenements.length = 0;
  roundsAvances = 0;
});

describe("V4-65 — le PNJ qui fuit l'allonge du personnage", () => {
  it("au contact : le tour s'arrête, la carte est offerte, le round ne passe pas", async () => {
    const faits = await jouer();
    expect(faits.at(-1)).toBe("le brigand perd courage (moral : 5 (dé : 10) contre DD 10) et tourne les talons : il quitte l'allonge de Ysolde, qui peut le frapper au passage.");
    expect(scenesEcrites.at(-1)?.npcEnPause).toMatchObject({ pnjParticipantId: "l-b", opportunite: true });
    expect(evenements.at(-1)?.opportunite).toEqual({ pnj_participant_id: "l-b", pnj_label: "le brigand" });
    expect(roundsAvances).toBe(0);
  });

  it("de loin, ou la réaction du personnage déjà prise : il s'enfuit sans rien offrir", async () => {
    zone = "near";
    expect(await jouer()).toContain("le brigand perd courage (moral : 5 (dé : 10) contre DD 10) et s'enfuit.");
    zone = "engaged";
    lignes = [pj({ reaction_at: "2:0", once: {} }), brigand()];
    expect(await jouer()).toContain("le brigand perd courage (moral : 5 (dé : 10) contre DD 10) et s'enfuit.");
    expect(evenements.at(-1)?.opportunite).toBeUndefined();
  });

  it("la reprise : la frappe racontée, puis la fuite achevée s'il tient debout ; la réponse s'écrit pour la carte", async () => {
    enPause = { combatId: "c1", pnjParticipantId: "l-b", naturel: 0, total: 0, degats: 0, critique: false, ca: 0, phrase: "", types: "", opportunite: true };
    const faits = await jouer({ pnjParticipantId: "l-b", touche: false, bonusCaPj: 0, opportunite: { frappe: true, faits: ["Ysolde frappe le brigand au passage : raté."] } });
    expect(faits.slice(0, 2)).toEqual(["Ysolde frappe le brigand au passage : raté.", "le brigand s'enfuit."]);
    expect(evenements.at(-1)?.reprise_opportunite).toEqual({ pnj_participant_id: "l-b", frappe: true });
    expect(scenesEcrites.at(-1)?.npcEnPause).toBeUndefined();
    expect((scenesEcrites.at(-1)?.present as unknown[]).length).toBe(0);
  });

  it("abattu par la frappe : il ne fuit plus", async () => {
    enPause = { combatId: "c1", pnjParticipantId: "l-b", naturel: 0, total: 0, degats: 0, critique: false, ca: 0, phrase: "", types: "", opportunite: true };
    lignes = [pj(), brigand(0)];
    const faits = await jouer({ pnjParticipantId: "l-b", touche: false, bonusCaPj: 0, opportunite: { frappe: true, faits: ["Ysolde frappe le brigand au passage : touché."] } });
    expect(faits).not.toContain("le brigand s'enfuit.");
  });

  it("restée sans réponse (une autre phrase jouée) : il s'est enfui", async () => {
    enPause = { combatId: "c1", pnjParticipantId: "l-b", naturel: 0, total: 0, degats: 0, critique: false, ca: 0, phrase: "", types: "", opportunite: true };
    const faits = await jouer();
    expect(faits[0]).toBe("le brigand s'enfuit.");
    expect(evenements.at(-1)?.reprise_opportunite).toEqual({ pnj_participant_id: "l-b", frappe: false });
  });
});

// V4-198 : le repos long des PNJ lit leur agenda complet.
vi.mock("@/src/server/repos/lifeAgenda", () => ({ listActiveAgenda: async () => [] }));
