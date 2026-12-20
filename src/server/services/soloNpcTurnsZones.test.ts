import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { SpacePlan } from "@/src/core/worldgen/spacePlan";

/**
 * V4-132 — Le tour des PNJ du solo : la zone posée (chausse-trappes) touche
 * le PNJ PENDANT son pas. La base est simulée, comme pour le plan (V3.2-127) ;
 * les coups de zone sont simulés aussi (leur logique a ses propres tests).
 */

// V4-124 : les états du ruleset, sans base : ceux du SRD.
vi.mock("@/src/server/services/definitionsDEtats", async () => {
  const { SRD_CONDITION_EFFECTS } = await import("@/src/core/rules/etats");
  return { definitionsDEtatsDeLaCampagne: async () => SRD_CONDITION_EFFECTS, definitionsDEtatsDuRuleset: async () => SRD_CONDITION_EFFECTS };
});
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
vi.mock("@/src/server/services/soloRollWindow", () => ({
  fenetreSurAttaqueDePnj: async () => reaction,
  fenetreSurDegatsDePnj: async (_s: unknown, p: { degats: number }) => ({ kind: "continue", degats: p.degats, names: null }),
  fenetreSurTestDePnj: async (_s: unknown, p: { total: number; dc: number }) => ({ kind: "continue", reussi: p.total >= p.dc, names: null }),
  fenetreSurSauvegardeDuPj: async (_s: unknown, p: { total: number; dc: number }) => ({ kind: "continue", reussi: p.total >= p.dc, names: null }),
}));
vi.mock("@/src/server/repos/combats", () => ({
  getCombatById: async () => ({ id: "c1", status: "running", round: 1 }),
  listCombatParticipants: async () => lignes,
  updateCombat: async () => undefined,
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
  patchCombatParticipant: async (_s: unknown, p: { participantId: string; patch: { resourcesUsed?: unknown } }) => {
    usagesEcrits.push({ id: p.participantId, resourcesUsed: p.patch.resourcesUsed });
  },
}));
const usagesEcrits: { id: string; resourcesUsed: unknown }[] = [];
let effetsAppliques: unknown[] = [];
vi.mock("@/src/server/services/targetedRoll", () => ({
  applyResolvedEffects: async (_s: unknown, p: { effects: unknown[] }) => {
    effetsAppliques = p.effects;
    return { changes: [] };
  },
}));
/** V4-104 : la fiche du personnage, pour ses sauvegardes (toutes à +0). */
vi.mock("@/src/server/services/characterActions", () => ({
  resolveCharacterActionContext: async () => ({ sheet: { concentrationKept: [], features: [], situationalModifiers: [], savingThrows: Object.fromEntries(["str", "dex", "con", "int", "wis", "cha"].map((c) => [c, { mod: 0 }])) } }),
}));
vi.mock("@/src/server/services/sessions", () => ({ getOrOpenSessionForCampaign: async () => "s1" }));
vi.mock("@/src/server/repos/sessions", () => ({ insertSessionEvent: async () => undefined, nextEventSeq: async () => 1 }));
vi.mock("@/src/server/repos/activeEffects", () => ({ listFeatureEffectsForBearers: async () => [] }));
vi.mock("@/src/server/services/runtimeState", () => ({ getEntityRuntimeState: async () => ({ concentration: null }), applyRuntimeStateChange: async () => undefined }));
/** Un dé qui fait toujours 10 : une attaque à +4 fait 14. */
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: () => 9 } }));

/** Les chausse-trappes posées à 18 m : un garde qui y entre est retenu là (Vitesse 0) et prend 1 dégât. */
let zones: unknown[] = [];
const pas: { avant: unknown; apres: unknown; prudent?: boolean }[] = [];
vi.mock("@/src/server/services/zonesLecture", async (orig) => ({
  ...(await orig<object>()),
  lireLesZones: async () => ({ zones, effets: [], campDe: () => null, ligneDe: () => null }),
}));
vi.mock("@/src/server/repos/campaigns", async (orig) => ({ ...(await orig<object>()), getCampaignById: async () => ({ world_id: "w" }) }));
let finDeTour = 0;
vi.mock("@/src/server/services/zonesALaTable", () => ({
  zonesAuPasDesPnj: async () => {
    finDeTour += 1;
    return [];
  },
  coupsDuPasEnMemoire: async (_s: unknown, p: { avant: unknown; apres: { x: number; y: number }; mover: { label: string }; prudent?: boolean }) => {
    pas.push({ avant: p.avant, apres: p.apres, prudent: p.prudent });
    return p.apres.x <= 18
      ? { phrases: [`${p.mover.label} dans Chausse-trappes : raté`], degats: [{ amount: 1, damage_type: "piercing" }], conditions: ["immobilise"], arret: { x: 18, y: 8 } }
      : { phrases: [], degats: [], conditions: [], arret: null };
  },
}));

const { jouerTourDesPnj } = await import("./soloNpcTurns");
const supabase = {} as SupabaseClient<Database>;

const pj = (x: number, y: number): Ligne => ({ id: "p-pj", entity_id: "pj", label: "Ysolde", is_ally: true, initiative: 20, display_order: 0, hp_current: 20, hp_max: 20, ac: 13, conditions: [], pos_x: x, pos_y: y });
const pnj = (id: string, x: number, y: number): Ligne => ({ id: `p-${id}`, entity_id: id, label: id, is_ally: false, initiative: 10, display_order: 1, hp_current: 11, hp_max: 11, ac: 12, conditions: [], pos_x: x, pos_y: y });
const epee = { name: "Épée", text: "Melee Attack Roll: +4, reach 1.5 m. Hit: 5 (1d6 + 2) slashing damage." };

beforeEach(() => {
  plan = cour;
  positionsEcrites.length = 0;
  scenesEcrites.length = 0;
  enPause = undefined;
  reaction = { kind: "continue", touche: true };
  usagesEcrits.length = 0;
  effetsAppliques = [];
  pas.length = 0;
  finDeTour = 0;
});

describe("V4-132 — la zone posée touche le PNJ pendant son pas", () => {
  it("le garde entre dans les chausse-trappes : il s'y arrête, prend le dégât et ne frappe pas", async () => {
    zones = [{ instanceId: "z1", label: "Chausse-trappes" }];
    lignes = [pj(10, 8), pnj("garde", 24, 8)];
    actions = { garde: [epee] };
    const faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    expect(pas).toHaveLength(1);
    // V4-132 (2014) : 12,5 m, plus que la moitié de sa Vitesse : il ne va pas prudemment.
    expect(pas[0]!.prudent).toBeUndefined();
    // Le relevé de fin de tour joue encore ce qui reste (sortir d'une Toile), sans refrapper une zone datée.
    expect(finDeTour).toBe(1);
    expect(faits.join(" ")).toContain("garde dans Chausse-trappes : raté");
    expect(faits.join(" ")).not.toMatch(/garde attaque|touche Ysolde/);
    expect(positionsEcrites.find((x) => x.id === "p-garde")?.position).toEqual({ x: 18, y: 8 });
    expect(effetsAppliques).toEqual(expect.arrayContaining([expect.objectContaining({ action: "deal_damage", who: "participant:p-garde", amount: 1 }), { action: "apply_condition", who: "participant:p-garde", key: "immobilise" }]));
  });

  it("V4-132 (2014) : un pas qui tient dans la moitié de sa Vitesse est prudent", async () => {
    zones = [{ instanceId: "z1", label: "Chausse-trappes" }];
    lignes = [pj(10, 8), pnj("garde", 14, 8)];
    actions = { garde: [epee] };
    pas.length = 0;
    await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    expect(pas[0]?.prudent).toBe(true);
  });

  it("sans zone posée, rien n'est lancé au pas", async () => {
    zones = [];
    lignes = [pj(10, 8), pnj("garde", 24, 8)];
    actions = { garde: [epee] };
    await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    expect(pas).toHaveLength(0);
  });
});

// V4-198 : le repos long des PNJ lit leur agenda complet.
vi.mock("@/src/server/repos/lifeAgenda", () => ({ listActiveAgenda: async () => [] }));
