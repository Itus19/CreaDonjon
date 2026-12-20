import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { SpacePlan } from "@/src/core/worldgen/spacePlan";

/**
 * V4-149 — le Nimbe sacré d'un paladin au tour des PNJ en solo : un ennemi
 * qui débute son tour dans l'aura subit Charisme + maîtrise de dégâts
 * radiants, sur le plan comme sans plan (au contact). La base est simulée,
 * comme pour les tests du tour sur le plan.
 */

// V4-124 : les états du ruleset, sans base : ceux du SRD.
vi.mock("@/src/server/services/definitionsDEtats", async () => {
  const { SRD_CONDITION_EFFECTS } = await import("@/src/core/rules/etats");
  return { definitionsDEtatsDeLaCampagne: async () => SRD_CONDITION_EFFECTS, definitionsDEtatsDuRuleset: async () => SRD_CONDITION_EFFECTS };
});
vi.mock("server-only", () => ({}));
// La fin du round décompte les effets posés : hors de ce que ce test simule.
// Un personnage qui porte un état relance ses sauvegardes en fin de tour : aucune ici.
vi.mock("@/src/server/services/repeatSaves", () => ({ rollRepeatSavesAtTurnEnd: async () => [] }));
vi.mock("@/src/server/services/effectExpiry", () => ({ expireFeatureEffects: async () => [] }));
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
let typeDe: Record<string, string> = {};
let zoneDe: Record<string, string> = {};
const positionsEcrites: { id: string; position: unknown }[] = [];

let enPause: Record<string, unknown> | undefined;
const scenesEcrites: Record<string, unknown>[] = [];
vi.mock("@/src/server/repos/sceneStates", () => ({
  getSceneState: async () => ({
    activeCombatId: "c1",
    locationId: "cour",
    present: lignes.filter((l) => !l.is_ally).map((l) => ({ entityId: l.entity_id, zone: zoneDe[l.entity_id] ?? "far" })),
    time: { day: 1, hour: 12, minute: 0 },
    ...(enPause ? { npcEnPause: enPause } : {}),
  }),
  putSceneState: async (_s: unknown, p: { state: Record<string, unknown> }) => {
    scenesEcrites.push(p.state);
  },
}));
/** V3.2-221 : la fenêtre de réaction du personnage touché (Bouclier) ; par défaut, aucune réaction possible. */
const reaction: { kind: "window"; windowId: string } | { kind: "continue"; touche: boolean } = { kind: "continue", touche: true };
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
        __v: 1, size: "medium", creature_type: typeDe[id] ?? "humanoïde", alignment: "neutre", ac: { value: 12 }, hp: { value: 11, hit_dice: "2d8" }, speed: "9 m",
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
/** Les effets du combat : le Nimbe sacré posé sur le personnage. */
let effetsDuCombat: Record<string, unknown>[] = [];
vi.mock("@/src/server/repos/activeEffects", () => ({ listFeatureEffectsForBearers: async () => effetsDuCombat }));
vi.mock("@/src/server/services/runtimeState", () => ({ getEntityRuntimeState: async () => ({ concentration: null }), applyRuntimeStateChange: async () => undefined }));
/** Un dé qui fait toujours 10 : une attaque à +4 fait 14. */
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: () => 9 } }));

const { jouerTourDesPnj } = await import("./soloNpcTurns");
const { planActivation } = await import("@/src/core/rules/activation");
const { effectToRow } = await import("@/src/core/rules/durableEffects");
const { zActivationBlockData } = await import("@/src/core/schemas/rule-blocks/playable");
const { readFileSync } = await import("node:fs");
const { resolve } = await import("node:path");
const supabase = {} as SupabaseClient<Database>;

const PLAYABLE = JSON.parse(readFileSync(resolve(process.cwd(), "data/srd/playable-2024.json"), "utf-8")) as Record<string, { activation?: unknown }>;
/** Le Nimbe sacré d'un paladin de niveau 20 (Charisme +5, maîtrise +6), posé comme par son activation, puis écrit en base. */
function nimbe(): Record<string, unknown> {
  const r = planActivation({
    actorId: "pj", resources: [{ key: "holy-nimbus", max: 1 }], used: {}, budget: null, currentTurn: "pj", round: 1, locale: "fr",
    block: zActivationBlockData.parse(PLAYABLE["devotion-holy-nimbus"]!.activation), activationId: "holy-nimbus", targetIds: ["pj"],
    ctx: { actors: { pj: { conditions: [], features: [], numbers: { proficiency: 6, "ability.cha": 5 } } } },
    rng: { nextInt: () => 0 },
  });
  if (!r.ok) throw new Error(r.reason);
  return { ...effectToRow(r.plan.applied[0]!, "devotion-holy-nimbus"), id: "e-nimbe", entity_id: "pj", combat_participant_id: null };
}

const pj = (x: number | null, y: number | null): Ligne => ({ id: "p-pj", entity_id: "pj", label: "Aldric", is_ally: true, initiative: 20, display_order: 0, hp_current: 20, hp_max: 20, ac: 18, conditions: [], pos_x: x, pos_y: y });
const pnj = (id: string, x: number | null, y: number | null): Ligne => ({ id: `p-${id}`, entity_id: id, label: id, is_ally: false, initiative: 10, display_order: 1, hp_current: 30, hp_max: 30, ac: 12, conditions: [], pos_x: x, pos_y: y });
const griffes = { name: "Griffes", text: "Melee Attack Roll: +4, reach 1.5 m. Hit: 5 (1d6 + 2) slashing damage." };
const radiants = () => (effetsAppliques as { action: string; who?: string; amount?: number }[]).filter((e) => e.action === "deal_damage" && e.who === "participant:p-goule");

beforeEach(() => {
  plan = cour;
  effetsAppliques = [];
  effetsDuCombat = [nimbe()];
  actions = { goule: [griffes] };
  typeDe = { goule: "mort-vivant" };
  zoneDe = {};
});

describe("V4-149 — le Nimbe sacré au tour des PNJ en solo", () => {
  it("sur le plan, une goule qui débute son tour à 3 m du paladin subit 11 dégâts radiants", async () => {
    lignes = [pj(10, 5), pnj("goule", 13, 5)];
    const faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    expect(faits.join(" ")).toContain("goule débute son tour dans Nimbe sacré : 11 dégâts radiants");
    expect(radiants().map((e) => e.amount)).toContain(11);
  });

  it("sur le plan, à 6 m : rien", async () => {
    lignes = [pj(10, 5), pnj("goule", 16, 5)];
    const faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    expect(faits.join(" ")).not.toContain("Nimbe sacré");
  });

  it("sans plan, au contact : frappée ; loin : non", async () => {
    plan = null;
    lignes = [pj(null, null), pnj("goule", null, null)];
    zoneDe = { goule: "engaged" };
    expect((await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ")).toContain("11 dégâts radiants");
    zoneDe = { goule: "far" };
    expect((await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ")).not.toContain("Nimbe sacré");
  });

  it("le paladin Étourdi (donc Neutralisé) : le Nimbe ne frappe plus, sur le plan comme sans plan", async () => {
    lignes = [{ ...pj(10, 5), conditions: ["stunned"] }, pnj("goule", 13, 5)];
    expect((await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ")).not.toContain("Nimbe sacré");
    plan = null;
    lignes = [{ ...pj(null, null), conditions: ["stunned"] }, pnj("goule", null, null)];
    zoneDe = { goule: "engaged" };
    expect((await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ")).not.toContain("Nimbe sacré");
  });

  it("sans Nimbe posé : rien", async () => {
    effetsDuCombat = [];
    lignes = [pj(10, 5), pnj("goule", 13, 5)];
    expect((await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ")).not.toContain("Nimbe sacré");
  });
});

// V4-198 : le repos long des PNJ lit leur agenda complet.
vi.mock("@/src/server/repos/lifeAgenda", () => ({ listActiveAgenda: async () => [] }));
