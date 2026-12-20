import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { SpacePlan } from "@/src/core/worldgen/spacePlan";

/**
 * V4-114 (C18) — Confusion, 1 au d10 : le PNJ use toute sa vitesse dans la
 * direction tirée, sur le plan ; s'il quitte l'allonge du personnage, celui-ci
 * peut le frapper au passage. La base est simulée, les dés sont posés.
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
/** V4-189 : les esprits de combat posés (le but « arreter » d'un garde), sinon aucun. */
let espritsPoses: Record<string, unknown> | undefined;
let typeDeCreature = "humanoïde";
const scenesEcrites: Record<string, unknown>[] = [];
vi.mock("@/src/server/repos/sceneStates", () => ({
  getSceneState: async () => ({
    activeCombatId: "c1",
    locationId: "cour",
    present: lignes.filter((l) => !l.is_ally).map((l) => ({ entityId: l.entity_id, zone: "far" })),
    time: { day: 1, hour: 12, minute: 0 },
    ...(enPause ? { npcEnPause: enPause } : {}),
    ...(espritsPoses ? { combatMinds: { combatId: "c1", agresseurId: "pj", cibleId: "garde", esprits: espritsPoses } } : {}),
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
        __v: 1, size: "medium", creature_type: typeDeCreature, alignment: "neutre", ac: { value: 12 }, hp: { value: 11, hit_dice: "2d8" }, speed: "9 m",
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
vi.mock("@/src/server/services/targetedRoll", () => ({
  applyResolvedEffects: async () => ({ changes: [] }),
}));
/** V4-104 : la fiche du personnage, pour ses sauvegardes (toutes à +0). */
/** V4-189 : `armeDuPj` — la hallebarde (Allonge) que le personnage tient, ou rien. */
let armeDuPj: string[] | null = null;
vi.mock("@/src/server/services/characterActions", () => ({
  resolveCharacterActionContext: async () => ({
    sheet: { features: [], size: { value: "medium" }, savingThrows: Object.fromEntries(["str", "dex", "con", "int", "wis", "cha"].map((c) => [c, { mod: 0 }])) },
    ...(armeDuPj
      ? { inventoryData: { items: [{ id: "h", qty: 1, equipped: true, ref: { kind: "rule", key: "halberd" } }] }, weaponByKey: { halberd: { isRanged: false, properties: armeDuPj } } }
      : {}),
  }),
}));
/** V4-189 : le sort du personnage vaincu (ligoté par le garde qui voulait l'arrêter), sans base. */
vi.mock("@/src/server/services/soloDowned", () => ({
  sortDuPersonnageVaincu: async (_s: unknown, p: { vainqueur: string; pjLabel: string; sort: string }) => ({ fait: `${p.vainqueur} : ${p.sort} de ${p.pjLabel}.`, inventaireAvant: null }),
  emmenerEnCaptivite: async () => "emmenée",
}));
vi.mock("@/src/server/services/sessions", () => ({ getOrOpenSessionForCampaign: async () => "s1" }));
vi.mock("@/src/server/repos/sessions", () => ({ insertSessionEvent: async () => undefined, nextEventSeq: async () => 1 }));
/** Confusion sur le garde, telle que `soloSpells` la range sur sa ligne de combat. */
const confusion = {
  id: "conf-1",
  label: "Confusion",
  entity_id: null,
  combat_participant_id: "p-garde",
  source_key: "confusion",
  modifiers: [],
  duration: { remainingRounds: 10, untilTurnEnd: null, untilRest: false },
  payload: {
    effectId: "confusion",
    activationId: "confusion",
    source: "pj",
    conditions: [],
    endsOn: [],
    concentration: true,
    tokenGrants: null,
    tokenUsesLeft: 0,
    startedRound: 1,
    restrictions: ["no_bonus_action", "no_reaction"],
    conduct: { table: { die: 10, entries: [{ from: 1, to: 1, order: "wander" }, { from: 2, to: 6, order: "halt" }, { from: 7, to: 8, order: "attack_random" }, { from: 9, to: 10, order: "free" }] } },
  },
};
vi.mock("@/src/server/repos/activeEffects", () => ({
  listFeatureEffectsForBearers: async (_s: unknown, p: { participantIds: string[] }) => (p.participantIds.includes("p-garde") ? [confusion] : []),
  deleteFeatureEffect: async () => undefined,
}));
vi.mock("@/src/server/services/runtimeState", () => ({ getEntityRuntimeState: async () => ({ concentration: null }), applyRuntimeStateChange: async () => undefined }));
vi.mock("@/src/server/services/effectExpiry", () => ({ expireFeatureEffects: async () => [] }));
vi.mock("@/src/server/services/repeatSaves", () => ({ rollRepeatSavesAtTurnEnd: async () => [] }));
vi.mock("@/src/server/services/concentrationDesPnj", () => ({ jetsDeConcentration: async () => [] }));
/** Les dés posés, dans l'ordre ; ensuite, toujours la plus haute face moins un (10 au d20). */
let des: number[] = [];
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: (max: number) => Math.min(max - 1, des.shift() ?? 9) } }));

const { jouerTourDesPnj } = await import("./soloNpcTurns");
const supabase = {} as SupabaseClient<Database>;

const pj = (x: number, y: number): Ligne => ({ id: "p-pj", entity_id: "pj", label: "Ysolde", is_ally: true, initiative: 20, display_order: 0, hp_current: 20, hp_max: 20, ac: 13, conditions: [], pos_x: x, pos_y: y });
const garde = (x: number, y: number): Ligne => ({ id: "p-garde", entity_id: "garde", label: "le garde", is_ally: false, initiative: 10, display_order: 1, hp_current: 11, hp_max: 11, ac: 12, conditions: [], pos_x: x, pos_y: y });
const epee = { name: "Épée", text: "Melee Attack Roll: +4, reach 1.5 m. Hit: 5 (1d6 + 2) slashing damage." };

beforeEach(() => {
  plan = cour;
  positionsEcrites.length = 0;
  scenesEcrites.length = 0;
  enPause = undefined;
  espritsPoses = undefined;
  typeDeCreature = "humanoïde";
  reaction = { kind: "continue", touche: true };
  usagesEcrits.length = 0;
  actions = { garde: [epee] };
});

describe("V4-114 — l'errance de Confusion sur le plan", () => {
  it("d10 = 1, vers l'est : il parcourt toute sa vitesse (9 m), et sa place s'écrit", async () => {
    lignes = [pj(28, 2), garde(2, 8)];
    des = [0, 1];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toMatch(/use tout son mouvement vers l'est \(\d+(,\d)? m\)\./);
    // La place libre la plus proche des 9 m à l'est (les places suivent la grille du plan).
    const place = positionsEcrites.find((p) => p.id === "p-garde")?.position as { x: number; y: number };
    expect(place.x).toBeGreaterThan(10);
    expect(Math.abs(place.y - 8)).toBeLessThan(0.5);
  });

  it("au contact du personnage, l'errance quitte son allonge : il peut le frapper au passage", async () => {
    lignes = [pj(1, 8), garde(2, 8)];
    des = [0, 1];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("le garde quitte l'allonge de Ysolde, qui peut le frapper au passage.");
    const pause = scenesEcrites.at(-1)?.npcEnPause as { opportunite?: boolean; vers?: { x: number; y: number } } | undefined;
    expect(pause?.opportunite).toBe(true);
    expect(pause?.vers?.x).toBeGreaterThan(10);
  });

  it("V4-189 : à 3 m d'un personnage qui tient une hallebarde (Allonge), l'errance quitte son allonge ; sans elle, non", async () => {
    armeDuPj = ["heavy", "reach", "two-handed"];
    lignes = [pj(1, 8), garde(4, 8)];
    des = [0, 1];
    const avec = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(avec).toContain("le garde quitte l'allonge de Ysolde, qui peut le frapper au passage.");
    armeDuPj = null;
    lignes = [pj(1, 8), garde(4, 8)];
    des = [0, 1];
    const sans = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(sans).not.toContain("quitte l'allonge");
  });

  it("contre le mur ouest : le mur l'arrête", async () => {
    lignes = [pj(28, 2), garde(0.5, 8)];
    des = [0, 3];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toMatch(/vers l'ouest( \(0,\d m\)\.|, mais aucun passage ne s'ouvre de ce côté\.)/);
  });
});

// V4-198 : le repos long des PNJ lit leur agenda complet.
vi.mock("@/src/server/repos/lifeAgenda", () => ({ listActiveAgenda: async () => [] }));

describe("V4-189 — l'ennemi assommé, le combat fini", () => {
  it("le seul ennemi assommé : le combat finit, il reste sans connaissance une heure aux Présents", async () => {
    lignes = [pj(1, 8), { ...garde(2, 8), hp_current: 1, conditions: ["unconscious", "assomme"] }];
    des = [];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("Le combat est terminé.");
    const ecrite = scenesEcrites.at(-1) as { assommes?: unknown; present?: { entityId: string; disposition?: string }[] };
    expect(ecrite.assommes).toEqual([{ entityId: "garde", locationId: "cour", reveil: { day: 1, hour: 13, minute: 0 }, zone: "far" }]);
    expect(ecrite.present?.find((p) => p.entityId === "garde")?.disposition).toBe("sans connaissance");
  });
});

describe("V4-189 — un PNJ qui veut arrêter sans tuer assomme le personnage", () => {
  const esprit = (but: string) => ({ garde: { but, protege: null, mod: 0, etat: "combat", testes: [] } });
  // Une bête sans mains n'empoigne pas : elle frappe tout de suite (8 dégâts sur 3 PV).
  const brute = () => ({ ...garde(2, 8), id: "p-brute" });

  it("but « arreter » : le coup qui mettrait à 0 PV assomme, et le combat est perdu", async () => {
    typeDeCreature = "bête";
    espritsPoses = esprit("arreter");
    lignes = [{ ...pj(1, 8), hp_current: 3 }, brute()];
    des = [];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("le garde assomme Ysolde au lieu de lui porter le coup fatal : 1 PV, sans connaissance.");
    expect(faits).toContain("Le combat est terminé : Ysolde est sans connaissance");
    expect(faits).toContain("le garde : capture de Ysolde.");
  });

  it("but « vaincre » : le même coup la met à terre", async () => {
    typeDeCreature = "bête";
    espritsPoses = esprit("vaincre");
    lignes = [{ ...pj(1, 8), hp_current: 3 }, brute()];
    des = [];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).not.toContain("assomme");
  });
});
