import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";

/**
 * V4-115 (F3, D11 + F5) — au tour solo, le dragon joue ses actions légendaires
 * entre les tours des autres, et le troll régénère au début de son tour, sauf
 * après du feu ou de l'acide. La base est simulée, le dé fait toujours 10.
 */

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/services/definitionsDEtats", async () => {
  const { SRD_CONDITION_EFFECTS } = await import("@/src/core/rules/etats");
  return { definitionsDEtatsDeLaCampagne: async () => SRD_CONDITION_EFFECTS, definitionsDEtatsDuRuleset: async () => SRD_CONDITION_EFFECTS };
});
vi.mock("@/src/server/services/debutDeTour", () => ({ debutDuTourDuPersonnage: async () => [] }));

type Ligne = { id: string; entity_id: string; label: string; is_ally: boolean; initiative: number; display_order: number; hp_current: number; hp_max: number; ac: number; conditions: string[]; pos_x: null; pos_y: null; resources_used?: Record<string, number> };
type Fiche = { traits: { name: string; text: string }[]; actions: { name: string; text: string }[]; legendary_actions: { name: string; text: string }[] };
let lignes: Ligne[] = [];
let fiches: Record<string, Fiche> = {};
let effetsAppliques: { action: string; who?: string; key?: string; amount?: number }[] = [];
const ecritures: { participantId: string; patch: { resourcesUsed?: Record<string, number> } }[] = [];

vi.mock("@/src/server/repos/sceneStates", () => ({
  getSceneState: async () => ({
    activeCombatId: "c1",
    locationId: "antre",
    present: lignes.filter((l) => !l.is_ally).map((l) => ({ entityId: l.entity_id, zone: "engaged" })),
    time: { day: 1, hour: 12, minute: 0 },
    combatMinds: { combatId: "c1", agresseurId: "pj", cibleId: "dragon", esprits: Object.fromEntries(lignes.filter((l) => !l.is_ally).map((l) => [l.entity_id, { but: "vaincre", protege: null, mod: 0, etat: "combat", testes: ["half_hp", "outnumbered", "ally_down"] }])) },
    ...(pauseStockee ? { npcEnPause: pauseStockee } : {}),
  }),
  putSceneState: async (_s: unknown, p: { state: { npcEnPause?: unknown } }) => {
    pauseStockee = p.state.npcEnPause;
  },
}));
/** V4-173 : la pause écrite par le tour (et relue à la reprise), et la réponse de la fenêtre sur les dégâts. */
let pauseStockee: unknown = undefined;
let fenetreOuverte = false;
vi.mock("@/src/server/services/soloRollWindow", () => ({
  fenetreSurAttaqueDePnj: async () => ({ kind: "continue", touche: true }),
  fenetreSurDegatsDePnj: async (_s: unknown, p: { degats: number }) => {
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
vi.mock("@/src/server/services/scenePlan", () => ({ planDeLaPiece: async () => null }));
vi.mock("@/src/server/services/combats", () => ({
  orderParticipants: (rows: Ligne[]) => [...rows].sort((a, b) => b.initiative - a.initiative),
  endCombat: async () => undefined,
  patchCombatParticipant: async (_s: unknown, p: { participantId: string; patch: { resourcesUsed?: Record<string, number> } }) => {
    ecritures.push(p);
  },
}));
vi.mock("@/src/server/services/targetedRoll", () => ({
  applyResolvedEffects: async (_s: unknown, p: { effects: typeof effetsAppliques }) => {
    effetsAppliques = p.effects;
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
vi.mock("@/src/server/repos/activeEffects", () => ({ listFeatureEffectsForBearers: async () => [], listItemCurseEffectsForEntity: async () => [], insertFeatureEffect: async () => undefined, deleteFeatureEffect: async () => undefined }));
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

// Textes du SRD 5.2.1.
const REND = { name: "Rend", text: "Melee Attack Roll: +14, reach 10 ft. Hit: 13 (1d10 + 8) Slashing damage plus 5 (2d4) Fire damage." };
const POUNCE = { name: "Pounce", text: "The dragon moves up to half its Speed, and it makes one Rend attack." };
const FIERY_RAYS = { name: "Fiery Rays", text: "The dragon uses Spellcasting to cast Scorching Ray. The dragon can't take this action again until the start of its next turn." };
const CLAW = { name: "Claw", text: "Melee Attack Roll: +7, reach 10 ft. Hit: 11 (2d6 + 4) Slashing damage." };
const REGENERATION = {
  name: "Regeneration",
  text: "The troll regains 15 Hit Points at the start of each of its turns. If the troll takes Acid or Fire damage, this trait doesn't function on the troll's next turn. The troll dies only if it starts its turn with 0 Hit Points and doesn't regenerate.",
};

const pj = (): Ligne => ({ id: "p-pj", entity_id: "pj", label: "Ysolde", is_ally: true, initiative: 20, display_order: 0, hp_current: 400, hp_max: 400, ac: 13, conditions: [], pos_x: null, pos_y: null });
const dragon = (resources_used: Record<string, number> = {}): Ligne => ({ id: "p-dragon", entity_id: "dragon", label: "le dragon", is_ally: false, initiative: 10, display_order: 1, hp_current: 256, hp_max: 256, ac: 19, conditions: [], pos_x: null, pos_y: null, resources_used });
const gobelin = (): Ligne => ({ id: "p-gob", entity_id: "gob", label: "le gobelin", is_ally: false, initiative: 5, display_order: 2, hp_current: 7, hp_max: 7, ac: 12, conditions: [], pos_x: null, pos_y: null });
const troll = (hp: number, conditions: string[] = []): Ligne => ({ id: "p-troll", entity_id: "troll", label: "le troll", is_ally: false, initiative: 10, display_order: 1, hp_current: hp, hp_max: 84, ac: 15, conditions, pos_x: null, pos_y: null });
const jouer = () => jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });

beforeEach(() => {
  fiches = {
    dragon: { traits: [], actions: [REND], legendary_actions: [FIERY_RAYS, POUNCE] },
    gob: { traits: [], actions: [{ name: "Scimitar", text: "Melee Attack Roll: +4, reach 5 ft. Hit: 5 (1d6 + 2) Slashing damage." }], legendary_actions: [] },
    troll: { traits: [REGENERATION], actions: [CLAW], legendary_actions: [] },
  };
  effetsAppliques = [];
  ecritures.length = 0;
  pauseStockee = undefined;
  fenetreOuverte = false;
});

describe("V4-115 — les actions légendaires au tour solo", () => {
  it("le dragon joue une action légendaire après le tour du personnage et après celui du gobelin, jamais après le sien", async () => {
    lignes = [pj(), dragon(), gobelin()];
    const faits = await jouer();
    const legendaires = faits.filter((f) => f.includes("action légendaire : Pounce"));
    expect(legendaires).toHaveLength(2);
    // Après le personnage, puis son propre tour (sa Saignée), puis le gobelin, puis l'action légendaire.
    const i1 = faits.findIndex((f) => f.includes("action légendaire : Pounce"));
    const iTour = faits.findIndex((f, i) => i > i1 && f.startsWith("le dragon attaque") && !f.includes("légendaire"));
    const iGob = faits.findIndex((f) => f.startsWith("le gobelin attaque"));
    const i2 = faits.findLastIndex((f) => f.includes("action légendaire : Pounce"));
    expect(i1).toBeLessThan(iTour);
    expect(iTour).toBeLessThan(iGob);
    expect(iGob).toBeLessThan(i2);
    // Le budget est rendu au début de son tour : il ne reste dépensé que l'action d'après le gobelin.
    expect(ecritures.find((e) => e.participantId === "p-dragon")?.patch.resourcesUsed).toEqual({ "legendary-actions": 1 });
  });

  it("sans budget, il n'agit pas avant son tour ; son tour le lui rend", async () => {
    lignes = [pj(), dragon({ "legendary-actions": 3 })];
    const faits = await jouer();
    expect(faits.filter((f) => f.includes("action légendaire"))).toHaveLength(0);
    expect(faits.some((f) => f.startsWith("le dragon attaque"))).toBe(true);
    expect(ecritures.find((e) => e.participantId === "p-dragon")?.patch.resourcesUsed).toEqual({});
  });
});

describe("V4-115 — un sort en action légendaire au tour solo", () => {
  it("l'action légendaire lance le sort de son incantation : sauvegarde, dégâts, budget et usage du jour", async () => {
    const BURST = { name: "Fiery Burst", text: "The dragon uses Spellcasting to cast Fireball." };
    const SPELLCASTING = { name: "Spellcasting", text: "The dragon casts one of the following spells, requiring no Material components and using Charisma as the spellcasting ability (spell save DC 21): 1/Day Each: Fireball" };
    fiches.dragon = { traits: [], actions: [REND, SPELLCASTING], legendary_actions: [BURST] };
    lignes = [pj(), dragon({ "spell:fireball": 0 }), gobelin()];
    const faits = await jouer();
    expect(faits.some((f) => f === "le dragon joue une action légendaire : Fiery Burst.")).toBe(true);
    expect(effetsAppliques.some((e) => e.action === "deal_damage" && e.who === "participant:p-pj")).toBe(true);
    // Lancée une fois (après le personnage) ; l'usage du jour est parti, l'action d'après le gobelin ne la relance pas.
    expect(faits.filter((f) => f.includes("Fiery Burst"))).toHaveLength(1);
    expect(ecritures.find((e) => e.participantId === "p-dragon")?.patch.resourcesUsed).toMatchObject({ "spell:fireball": 1 });
  });
});

describe("V4-115 — la Régénération du troll au tour solo", () => {
  it("il régénère 15 PV au début de son tour", async () => {
    lignes = [pj(), troll(30)];
    const faits = await jouer();
    expect(faits).toContain("le troll régénère 15 PV (Regeneration).");
    expect(effetsAppliques).toContainEqual({ action: "heal", who: "participant:p-troll", amount: 15 });
  });

  it("il ne régénère pas s'il a subi du feu depuis son dernier tour ; la marque tombe", async () => {
    lignes = [pj(), troll(30, ["subi:fire"])];
    const faits = await jouer();
    expect(faits.some((f) => f.startsWith("le troll ne régénère pas (Regeneration : il a subi des dégâts de feu)"))).toBe(true);
    expect(effetsAppliques.some((e) => e.action === "heal")).toBe(false);
    expect(effetsAppliques).toContainEqual({ action: "remove_condition", who: "participant:p-troll", key: "subi:fire" });
  });

  it("brûlé par une créature alliée du personnage plus tôt dans le même passage, il ne régénère pas à son tour", async () => {
    fiches.mage = { traits: [], actions: [{ name: "Fire Bolt", text: "Ranged Attack Roll: +30, range 120 ft. Hit: 11 (2d10) Fire damage." }], legendary_actions: [] };
    const mage: Ligne = { id: "p-mage", entity_id: "mage", label: "la mage", is_ally: true, initiative: 15, display_order: 1, hp_current: 30, hp_max: 30, ac: 12, conditions: [], pos_x: null, pos_y: null };
    lignes = [pj(), mage, troll(60)];
    const faits = await jouer();
    expect(faits.some((f) => f.startsWith("la mage attaque le troll"))).toBe(true);
    expect(faits.some((f) => f.startsWith("le troll ne régénère pas (Regeneration : il a subi des dégâts de feu)"))).toBe(true);
    expect(effetsAppliques.some((e) => e.action === "heal")).toBe(false);
  });

  it("à 0 PV, il se relève en régénérant, ou meurt si l'acide l'en empêche", async () => {
    lignes = [pj(), troll(0, ["regeneration_a_zero"])];
    const releve = await jouer();
    expect(releve).toContain("le troll régénère 15 PV (Regeneration).");
    expect(releve.some((f) => f.startsWith("le troll attaque"))).toBe(true);

    effetsAppliques = [];
    lignes = [pj(), troll(0, ["regeneration_a_zero", "subi:acid"])];
    const mort = await jouer();
    expect(mort.some((f) => f.includes("ne régénère pas") && f.includes("et meurt"))).toBe(true);
    expect(mort.some((f) => f.startsWith("le troll attaque"))).toBe(false);
    expect(effetsAppliques).toContainEqual({ action: "remove_condition", who: "participant:p-troll", key: "regeneration_a_zero" });
  });

  it("à 0 PV sans la marque (déjà mort), il ne revient pas", async () => {
    lignes = [pj(), troll(0)];
    const faits = await jouer();
    expect(faits.some((f) => f.includes("régénère"))).toBe(false);
  });
});

describe("V4-173 — une action légendaire qui blesse le personnage ouvre la fenêtre sur ses dégâts", () => {
  it("le tour attend avant celui du dragon ; à la reprise, les dégâts réduits tombent puis le dragon joue son tour", async () => {
    lignes = [pj(), dragon(), gobelin()];
    fenetreOuverte = true;
    const avant = await jouer();
    expect(avant.join(" ")).toContain("Ysolde peut réagir.");
    expect(avant.some((f) => f.startsWith("le dragon attaque") && !f.includes("légendaire"))).toBe(false);
    expect(pauseStockee).toMatchObject({ pnjParticipantId: "p-dragon", surLesDegats: true, legendaire: { fin: false, finissantAvant: "p-pj" } });
    effetsAppliques = [];
    const apres = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj", reprise: { pnjParticipantId: "p-dragon", touche: true, bonusCaPj: 0, degats: 3 } });
    expect(apres.join(" ")).toContain("Dégâts : 3");
    expect(effetsAppliques.find((e) => e.action === "deal_damage" && e.who === "participant:p-pj")?.amount).toBe(3);
    // Puis son tour, et celui du gobelin.
    expect(apres.some((f) => f.startsWith("le dragon attaque") && !f.includes("légendaire"))).toBe(true);
    expect(apres.some((f) => f.startsWith("le gobelin attaque"))).toBe(true);
  });
});

// V4-198 : le repos long des PNJ lit leur agenda complet.
vi.mock("@/src/server/repos/lifeAgenda", () => ({ listActiveAgenda: async () => [] }));
