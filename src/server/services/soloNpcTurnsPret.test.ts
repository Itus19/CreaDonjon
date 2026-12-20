import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { SpacePlan } from "@/src/core/worldgen/spacePlan";

/**
 * V4-67 — Se tenir prêt dans le tour des PNJ. La base est simulée (comme
 * `soloNpcTurnsPlan.test.ts`) : on vérifie que le PNJ qui s'approche subit
 * l'attaque préparée et que la réaction se dépense, qu'un sort préparé se
 * dissipe quand la concentration rompt, que l'action est perdue au début du
 * tour suivant si rien ne vient, et qu'un garde qui défend se tient prêt.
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
let preparees: Record<string, unknown>[] = [];
let esprits: Record<string, unknown> | undefined;
let concentration: { spell_key: string; label: string } | null = null;
const reactions: string[] = [];
const coupsPrepares: { distance: boolean }[] = [];
const scenesEcrites: Record<string, unknown>[] = [];
vi.mock("@/src/server/repos/sceneStates", () => ({
  getSceneState: async () => ({
    activeCombatId: "c1",
    locationId: "cour",
    present: lignes.filter((l) => !l.is_ally).map((l) => ({ entityId: l.entity_id, zone: "far" })),
    time: { day: 1, hour: 12, minute: 0 },
    ...(enPause ? { npcEnPause: enPause } : {}),
    ...(preparees.length > 0 ? { actionsPreparees: preparees } : {}),
    ...(esprits ? { combatMinds: { combatId: "c1", agresseurId: "pj", cibleId: "garde", esprits } } : {}),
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
  resolveCharacterActionContext: async () => ({ sheet: { concentrationKept: [], features: [], savingThrows: Object.fromEntries(["str", "dex", "con", "int", "wis", "cha"].map((c) => [c, { mod: 0 }])) } }),
}));
vi.mock("@/src/server/services/sessions", () => ({ getOrOpenSessionForCampaign: async () => "s1" }));
vi.mock("@/src/server/repos/sessions", () => ({ insertSessionEvent: async () => undefined, nextEventSeq: async () => 1 }));
vi.mock("@/src/server/repos/activeEffects", () => ({ listFeatureEffectsForBearers: async () => [] }));
vi.mock("@/src/server/services/runtimeState", () => ({ getEntityRuntimeState: async () => ({ concentration }), applyRuntimeStateChange: async () => undefined }));
vi.mock("@/src/server/services/concentration", () => ({
  breakConcentration: async () => {
    concentration = null;
    return { next: null, broken: null };
  },
  setConcentration: async () => ({ next: null, broken: null }),
}));
vi.mock("@/src/server/services/concentrationDesPnj", () => ({
  jetsDeConcentration: async (_s: unknown, p: { coups: number[] }) => {
    if (p.coups.length === 0 || !concentration) return [];
    concentration = null;
    return ["Ysolde perd sa concentration sur Projectile magique (préparé)."];
  },
}));
vi.mock("@/src/server/services/opportunite", async (importOriginal) => ({
  usageDe: (await importOriginal<typeof import("@/src/server/services/opportunite")>()).usageDe,
  depenserReaction: async (_s: unknown, p: { id: string }) => {
    reactions.push(p.id);
  },
  opportunitesContreLePj: async () => [],
}));
/** L'attaque préparée du personnage : 20 dégâts, de quoi abattre un garde de 11 PV. */
let degatsPrepares = 20;
vi.mock("@/src/server/services/jetDuPjEnReaction", () => ({
  aUneArmeADistance: async () => false,
  jetAuPassageDuPj: async (_s: unknown, p: { cible: { label: string }; preparee?: { distance: boolean } }) => {
    if (p.preparee) coupsPrepares.push(p.preparee);
    return { phrase: `Ysolde frappe ${p.cible.label} (action préparée) — touché. Dégâts : ${degatsPrepares}.`, degats: degatsPrepares };
  },
}));
/** Un dé qui fait toujours 10 : une attaque à +4 fait 14. */
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: () => 9 } }));

const { jouerTourDesPnj } = await import("./soloNpcTurns");
const supabase = {} as SupabaseClient<Database>;

const pj = (x: number, y: number): Ligne => ({ id: "p-pj", entity_id: "pj", label: "Ysolde", is_ally: true, initiative: 20, display_order: 0, hp_current: 20, hp_max: 20, ac: 13, conditions: [], pos_x: x, pos_y: y });
const pnj = (id: string, x: number, y: number): Ligne => ({ id: `p-${id}`, entity_id: id, label: id, is_ally: false, initiative: 10, display_order: 1, hp_current: 11, hp_max: 11, ac: 12, conditions: [], pos_x: x, pos_y: y });
const epee = { name: "Épée", text: "Melee Attack Roll: +4, reach 1.5 m. Hit: 5 (1d6 + 2) slashing damage." };
const prete = (p: Record<string, unknown> = {}) => ({ combatId: "c1", participantId: "p-pj", declencheur: "approche", action: "attaque", round: 1, ...p });
const derniereScene = () => scenesEcrites[scenesEcrites.length - 1]!;

beforeEach(() => {
  plan = cour;
  positionsEcrites.length = 0;
  scenesEcrites.length = 0;

  enPause = undefined;
  reaction = { kind: "continue", touche: true };
  usagesEcrits.length = 0;
  effetsAppliques = [];
  preparees = [];
  esprits = undefined;
  concentration = null;
  reactions.length = 0;
  coupsPrepares.length = 0;
  degatsPrepares = 20;
});

describe("Se tenir prêt dans le tour des PNJ (V4-67)", () => {
  /** Le tour reprend après la réponse de la carte (esquisse B) : la pause écrite, et le garde là où son pas l'a mené. */
  const reprendre = async (cibleId: string | null, x = 11) => {
    enPause = derniereScene().npcEnPause as Record<string, unknown>;
    preparees = (derniereScene().actionsPreparees as Record<string, unknown>[] | undefined) ?? [];
    lignes = lignes.map((l) => (l.id === "p-garde" ? { ...l, pos_x: x } : l));
    return jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj", reprise: { pnjParticipantId: "p-garde", touche: false, bonusCaPj: 0, pret: { cibleId } } });
  };

  it("« je me tiens prêt à frapper le premier qui entre » : le tour attend, la carte propose le garde, rien ne part d'office", async () => {
    lignes = [pj(10, 8), pnj("garde", 16, 8)];
    actions = { garde: [epee] };
    preparees = [prete()];
    const faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    expect(faits[0]).toMatch(/^garde s'approche \(.+ m\)\.$/);
    expect(faits[1]).toBe("garde arrive à portée : Ysolde peut lâcher son action prête.");
    expect(faits.join(" ")).not.toContain("attaque Ysolde");
    expect(reactions).toEqual([]);
    expect(derniereScene().npcEnPause).toMatchObject({ pnjParticipantId: "p-garde", pret: { declencheur: "approche", cibles: ["p-garde"] }, cibleId: "p-pj", suite: ["Épée"] });
    expect(derniereScene().actionsPreparees).toHaveLength(1);
  });

  it("la cible choisie subit l'attaque préparée, la réaction est dépensée ; abattu, le garde n'attaque pas", async () => {
    lignes = [pj(10, 8), pnj("garde", 16, 8)];
    actions = { garde: [epee] };
    preparees = [prete()];
    await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    const faits = await reprendre("p-garde");
    expect(faits).toContain("Ysolde frappe garde (action préparée) — touché. Dégâts : 20.");
    expect(faits.join(" ")).not.toContain("attaque Ysolde");
    expect(coupsPrepares).toEqual([{ distance: false }]);
    expect(reactions).toEqual(["p-pj"]);
    expect(effetsAppliques).toContainEqual({ action: "deal_damage", who: "participant:p-garde", amount: 20 });
    expect(derniereScene().actionsPreparees).toBeUndefined();
    expect(derniereScene().npcEnPause).toBeUndefined();
  });

  it("le PNJ qui survit au coup préparé frappe ensuite", async () => {
    degatsPrepares = 3;
    lignes = [pj(10, 8), pnj("garde", 16, 8)];
    actions = { garde: [epee] };
    preparees = [prete()];
    await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    const faits = await reprendre("p-garde");
    const i = faits.findIndex((f) => f.includes("(action préparée)"));
    expect(i).toBeGreaterThanOrEqual(0);
    expect(faits[i + 1]).toMatch(/^garde attaque Ysolde avec Épée/);
  });

  it("toutes les cibles à portée : le chef déjà au contact est proposé aussi, et peut être choisi", async () => {
    lignes = [pj(10, 8), pnj("garde", 16, 8), { ...pnj("chef", 11, 8), initiative: 5 }];
    actions = { garde: [epee], chef: [epee] };
    preparees = [prete()];
    await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    expect(derniereScene().npcEnPause).toMatchObject({ pret: { cibles: ["p-garde", "p-chef"] } });
    const faits = await reprendre("p-chef");
    expect(faits).toContain("Ysolde frappe chef (action préparée) — touché. Dégâts : 20.");
    // Le garde, intact, frappe ensuite ; le chef est tombé.
    expect(faits.join(" ")).toMatch(/garde attaque Ysolde avec Épée/);
    expect(faits.join(" ")).not.toMatch(/chef attaque Ysolde/);
  });

  it("« Pas encore » : rien ne part, l'action reste prête, le garde attaque", async () => {
    lignes = [pj(10, 8), pnj("garde", 16, 8)];
    actions = { garde: [epee] };
    preparees = [prete()];
    await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    const faits = await reprendre(null);
    expect(faits).toContain("Ysolde garde son action prête.");
    expect(faits.join(" ")).toMatch(/garde attaque Ysolde avec Épée/);
    expect(reactions).toEqual([]);
    // Rien d'autre n'est venu ce round : au début du tour du personnage, elle est perdue.
    expect(faits).toContain("Rien n'est venu : l'action que Ysolde tenait prête est perdue.");
  });

  it("la carte restée sans réponse (une autre phrase) : l'action est perdue et ne se redéclenche pas", async () => {
    lignes = [pj(10, 8), pnj("garde", 16, 8)];
    actions = { garde: [epee] };
    preparees = [prete()];
    await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    enPause = derniereScene().npcEnPause as Record<string, unknown>;
    preparees = (derniereScene().actionsPreparees as Record<string, unknown>[] | undefined) ?? [];
    const faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    expect(faits[0]).toBe("Rien n'est venu : l'action que Ysolde tenait prête est perdue.");
    expect(faits.join(" ")).not.toContain("peut lâcher son action prête");
    expect(derniereScene().npcEnPause).toBeUndefined();
  });

  it("hors d'allonge, sans arme à distance, personne n'est proposé : l'action attend sans bruit", async () => {
    lignes = [pj(1, 8), pnj("garde", 20, 8)];
    actions = { garde: [{ name: "Arc", text: "Ranged Attack Roll: +4, range 24/96 m. Hit: 5 (1d6 + 2) piercing damage." }] };
    preparees = [prete({ declencheur: "attaque" })];
    const faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    expect(faits.join(" ")).not.toContain("peut lâcher son action prête");
    expect(derniereScene().npcEnPause).toBeUndefined();
  });

  it("rien ne se déclenche : l'action est perdue au début du tour suivant", async () => {
    lignes = [pj(10, 8), pnj("garde", 11, 8)];
    actions = { garde: [epee] };
    preparees = [prete({ declencheur: "sort" })];
    const faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    expect(faits).toContain("Rien n'est venu : l'action que Ysolde tenait prête est perdue.");
    expect(reactions).toEqual([]);
    expect(derniereScene().actionsPreparees).toBeUndefined();
  });

  it("un sort préparé « s'il attaque » : le coup rompt la concentration, le sort se dissipe sans partir", async () => {
    concentration = { spell_key: "magic-missile", label: "Projectile magique (préparé)" };
    lignes = [pj(10, 8), pnj("garde", 11, 8)];
    actions = { garde: [epee] };
    preparees = [prete({ declencheur: "attaque", action: "sort", sortKey: "magic-missile", sortLabel: "Projectile magique", slotLevel: 1 })];
    const faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    expect(faits).toContain("Ysolde perd sa concentration sur Projectile magique (préparé).");
    expect(faits).toContain("Projectile magique s'est dissipé avec la concentration de Ysolde : rien ne part.");
    // Dissipé, il ne s'offre pas : aucune carte, aucune réaction.
    expect(derniereScene().npcEnPause).toBeUndefined();
    expect(reactions).toEqual([]);
  });

  it("le garde qui défend, indemne et loin, tient sa place et se tient prêt (symétrie)", async () => {
    lignes = [pj(1, 8), pnj("garde", 20, 8)];
    actions = { garde: [epee] };
    esprits = { garde: { but: "defendre", protege: null, mod: 0, etat: "combat", testes: [] } };
    const faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    expect(faits[0]).toBe("garde tient sa place, une attaque prête pour le premier qui vient à lui.");
    expect(positionsEcrites).toHaveLength(0);
    expect(derniereScene().actionsPreparees).toEqual([{ combatId: "c1", participantId: "p-garde", declencheur: "approche", action: "attaque", round: 1 }]);
  });

  it("au tour suivant du garde, ce qu'il tenait prêt est perdu ; blessé, il charge", async () => {
    lignes = [pj(1, 8), { ...pnj("garde", 20, 8), hp_current: 6 }];
    actions = { garde: [epee] };
    esprits = { garde: { but: "defendre", protege: null, mod: 0, etat: "combat", testes: ["demi_pv"] } };
    preparees = [prete({ participantId: "p-garde" })];
    const faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    expect(faits.join(" ")).toMatch(/garde s'approche/);
    expect(derniereScene().actionsPreparees).toBeUndefined();
  });
});

// V4-198 : le repos long des PNJ lit leur agenda complet.
vi.mock("@/src/server/repos/lifeAgenda", () => ({ listActiveAgenda: async () => [] }));
