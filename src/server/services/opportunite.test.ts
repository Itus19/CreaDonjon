import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { CombatParticipantRow } from "@/src/server/repos/combats";

/**
 * V4-65 — les attaques d'opportunité contre le personnage qui recule, la
 * Parade d'un PNJ, et la concentration d'un PNJ touché. Les lectures, les
 * écritures et le dé sont simulés : on vérifie qui frappe, qui pare, et que
 * le serveur le fait seul (règle 8).
 */

const ligne = (p: Partial<CombatParticipantRow> & { id: string }): CombatParticipantRow =>
  ({
    combat_id: "c",
    source_kind: "entity",
    entity_id: null,
    rule_key: null,
    label: p.id,
    initiative: 10,
    ac: 12,
    hp_max: 10,
    hp_current: 10,
    temp_hp: 0,
    conditions: [],
    concentration: null,
    resources_used: {},
    turn_usage: { reaction_at: null, once: {} },
    is_ally: false,
    display_order: 0,
    created_at: "",
    pos_x: null,
    pos_y: null,
    hidden_from_players: false,
    stealth_total: null,
    form: null,
    summoned_by: null,
    controlled_by: null,
    source_rule_key: null,
    ...p,
  }) as CombatParticipantRow;

const BANDIT = {
  __v: 1,
  size: "Medium",
  creature_type: "humanoid",
  ac: { value: 12 },
  hp: { value: 11 },
  legendary_actions: [],
  abilities: { str: 11, dex: 12, con: 12, int: 10, wis: 10, cha: 10 },
  speed: "30 ft.",
  actions: [{ name: "Cimeterre", text: "Melee Attack Roll: +3, reach 5 ft. Hit: 4 (1d6 + 1) Slashing damage." }],
  reactions: [{ name: "Parade", text: "Trigger: The bandit is hit by a melee attack roll while holding a weapon. Response: The bandit adds 2 to its AC against that attack, possibly causing it to miss." }],
  traits: [],
};

/** V4-176 : le chef gobelin et sa réaction Détourner l'attaque. */
const CHEF = {
  ...BANDIT,
  size: "Small",
  reactions: [
    {
      name: "Redirect Attack",
      text: "Trigger: A creature the goblin can see makes an attack roll against it. Response: The goblin chooses a Small or Medium ally within 5 feet of itself. The goblin and that ally swap places, and the ally becomes the target of the attack instead.",
    },
  ],
};

/** V4-184 : le nalfeshnie et sa réaction Poursuite. */
const NALFESHNIE = {
  ...BANDIT,
  size: "Large",
  actions: [...BANDIT.actions, { name: "Teleport", text: "The nalfeshnee teleports up to 120 feet to an unoccupied space it can see." }],
  reactions: [
    {
      name: "Pursuit",
      text: "Trigger: Another creature the nalfeshnee can see ends its move within 120 feet of the nalfeshnee. Response: The nalfeshnee uses Teleport, but its destination space must be within 10 feet of the triggering creature.",
    },
  ],
};

/** V4-184 : le géant de pierre et Dévier le projectile. */
const GEANT = {
  ...BANDIT,
  size: "Huge",
  reactions: [
    {
      name: "Deflect Missile (Recharge 5-6)",
      text: "Trigger: The giant is hit by a ranged attack roll and takes Bludgeoning, Piercing, or Slashing damage from it. Response: The giant reduces the damage it takes from the attack by 11 (1d10 + 6), and if that damage is reduced to 0, the giant can redirect some of the attack's force. Dexterity Saving Throw: DC 17, one creature the giant can see within 60 feet. Failure: 11 (1d10 + 6) Force damage.",
    },
  ],
};

/** V4-184 : l'hydre et ses Têtes réactives. */
const HYDRE = {
  ...BANDIT,
  size: "Huge",
  reactions: [],
  traits: [
    { name: "Multiple Heads", text: "The hydra has five heads. Whenever the hydra takes 25 damage or more on a single turn, one of its heads dies. The hydra dies if all its heads are dead. At the end of each of its turns when it has at least one living head, the hydra grows two heads for each of its heads that died since its last turn, unless it has taken Fire damage since its last turn. The hydra regains 20 Hit Points when it grows new heads." },
    { name: "Reactive Heads", text: "For each head the hydra has beyond one, it gets an extra Reaction that can be used only for Opportunity Attacks." },
  ],
};

let lignes: CombatParticipantRow[] = [];
let naturels: number[] = [];
const ecritures: { id: string; turnUsage?: unknown }[] = [];
const effets: unknown[] = [];
const patchs: { participantId: string; patch: unknown }[] = [];
let scene: Record<string, unknown> = {};

// V4-124 : les états du ruleset, sans base : ceux du SRD.
vi.mock("@/src/server/services/definitionsDEtats", async () => {
  const { SRD_CONDITION_EFFECTS } = await import("@/src/core/rules/etats");
  return { definitionsDEtatsDeLaCampagne: async () => SRD_CONDITION_EFFECTS, definitionsDEtatsDuRuleset: async () => SRD_CONDITION_EFFECTS };
});
vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/combats", () => ({
  getCombatById: async () => ({ id: "c", status: "running", round: 2, turn_index: 0 }),
  listCombatParticipants: async () => lignes,
  updateCombatParticipant: async (_s: unknown, id: string, patch: { turnUsage?: unknown }) => {
    ecritures.push({ id, ...patch });
    return lignes.find((l) => l.id === id);
  },
}));
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => scene }));
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypeForEntities: async (_s: unknown, ids: string[]) =>
    ids.map((entity_id) => ({ entity_id, data: entity_id === "hydre" ? HYDRE : entity_id === "chef" ? CHEF : entity_id === "nalf" ? NALFESHNIE : entity_id === "geant" ? GEANT : entity_id === "ogre" ? { ...BANDIT, size: "Large" } : { ...BANDIT, saving_throws: { con: 1 } } })),
}));
const journalCombat: { targetId: string; restoreTurnUsage?: boolean }[] = [];
vi.mock("@/src/server/services/combats", () => ({
  journalCombatEvent: async (_s: unknown, _c: unknown, e: { targetId: string; restoreTurnUsage?: boolean }) => {
    journalCombat.push(e);
  },
  orderParticipants: (l: CombatParticipantRow[]) => l,
  patchCombatParticipant: async (_s: unknown, p: { participantId: string; patch: unknown }) => {
    patchs.push(p);
  },
}));
vi.mock("@/src/server/services/targetedRoll", () => ({
  applyResolvedEffects: async (_s: unknown, p: { effects: unknown[] }) => {
    effets.push(...p.effects);
    return { changes: [] };
  },
}));
vi.mock("@/src/server/services/runtimeState", () => ({ getEntityRuntimeState: async () => ({ concentration: null }) }));
vi.mock("@/src/server/services/concentration", () => ({ breakConcentration: async () => undefined }));
vi.mock("@/src/server/services/characterActions", () => ({ resolveCharacterActionContext: async () => null }));
/** La fenêtre de réaction du personnage touché (Bouclier) ; par défaut, aucune réaction possible. */
let reaction: { kind: "window"; windowId: string } | { kind: "continue"; touche: boolean } = { kind: "continue", touche: true };
const fenetres: Record<string, unknown>[] = [];
vi.mock("@/src/server/services/soloRollWindow", () => ({
  fenetreSurAttaqueDePnj: async (_s: unknown, p: Record<string, unknown>) => {
    fenetres.push(p);
    return reaction;
  },
}));
const journal: Record<string, unknown>[] = [];
vi.mock("@/src/server/services/sessions", () => ({ getOrOpenSessionForCampaign: async () => "s1" }));
vi.mock("@/src/server/repos/sessions", () => ({
  insertSessionEvent: async (_s: unknown, e: { payload: Record<string, unknown> }) => {
    journal.push(e.payload);
    return { id: "e1" };
  },
  nextEventSeq: async () => 1,
}));
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: () => (naturels.shift() ?? 10) - 1 } }));
vi.mock("@/src/server/repos/activeEffects", () => ({ listFeatureEffectsForBearers: async () => [] }));

const { detournerLAttaque, devierLeProjectile, poursuitesContreLePj, sanctuaireContreLePj, opportunitesContreLePj, paradeDuPnj, reprendreOpportunites } = await import("./opportunite");
const { jetsDeConcentrationDesPnj } = await import("./concentrationDesPnj");
const supabase = {} as SupabaseClient<Database>;

const pj = () => ligne({ id: "lpj", entity_id: "pj", label: "Kaëlis", is_ally: true, ac: 14, hp_current: 20 });
const bandit = (p: Partial<CombatParticipantRow> = {}) => ligne({ id: "lb", entity_id: "b", label: "le brigand", ...p });

function reculer(avant: "engaged" | "near", turnUsagePj?: unknown) {
  if (turnUsagePj) lignes = lignes.map((l) => (l.id === "lpj" ? { ...l, turn_usage: turnUsagePj as CombatParticipantRow["turn_usage"] } : l));
  return opportunitesContreLePj(supabase, {
    campaignId: "camp",
    callerId: "u",
    combatId: "c",
    pcEntityId: "pj",
    locale: "fr",
    depart: { kind: "zones", avant: new Map([["b", avant]]), apres: new Map([["b", "near"]]) },
  });
}

beforeEach(() => {
  lignes = [pj(), bandit()];
  naturels = [];
  ecritures.length = 0;
  effets.length = 0;
  patchs.length = 0;
  scene = { activeCombatId: "c", present: [] };
  reaction = { kind: "continue", touche: true };
  fenetres.length = 0;
  journal.length = 0;
});

describe("V4-65 — le personnage recule sans se désengager", () => {
  it("le PNJ au contact frappe, le serveur lance tout, sa réaction est dépensée", async () => {
    naturels = [15, 4];
    const faits = await reculer("engaged");
    expect(faits[0]).toBe("Kaëlis quitte l'allonge de le brigand : attaque d'opportunité avec Cimeterre, 18 (dé : 15) contre CA 14 — touché. Dégâts : 5 tranchants.");
    expect(effets).toEqual([{ action: "deal_damage", who: "participant:lpj", amount: 5 }]);
    expect(ecritures).toEqual([{ id: "lb", turnUsage: { reaction_at: "2:0", once: {} } }]);
    // Journalisée avec la ligne d'avant : « Annuler ce tour » rend la réaction.
    expect(journalCombat.at(-1)).toMatchObject({ targetId: "lb", restoreTurnUsage: true });
  });

  it("désengagé (V4-66), rien", async () => {
    expect(await reculer("engaged", { reaction_at: null, once: {}, budget: { at: "2:0", action: 0, bonus: 1, attacks: 0, extraNotMagic: 0, disengaged: true } })).toEqual([]);
  });

  it("un PNJ qui n'était pas au contact, ou qui a déjà réagi ce round, ne frappe pas", async () => {
    expect(await reculer("near")).toEqual([]);
    lignes = [pj(), bandit({ turn_usage: { reaction_at: "2:0", once: {} } })];
    expect(await reculer("engaged")).toEqual([]);
  });

  it("V4-184 : l'hydre qui a déjà réagi frappe d'une autre tête ; ses deux têtes n'en donnent qu'une de plus", async () => {
    lignes = [pj(), ligne({ id: "lh", entity_id: "hydre", label: "l'hydre", hp_max: 184, hp_current: 184, conditions: ["tetes:2:0:184"], turn_usage: { reaction_at: "2:0", once: {} } })];
    const depart = { kind: "zones" as const, avant: new Map([["hydre", "engaged" as const]]), apres: new Map([["hydre", "near" as const]]) };
    const lancer = () => opportunitesContreLePj(supabase, { campaignId: "camp", callerId: "u", combatId: "c", pcEntityId: "pj", locale: "fr", depart });
    naturels = [15, 4];
    const coup = await lancer();
    expect(coup).toContain("l'hydre frappe d'une autre tête (Têtes réactives).");
    expect(ecritures).toEqual([{ id: "lh", turnUsage: { reaction_at: "2:0", once: { tetes_reactives: "2:1" } } }]);
    lignes = [pj(), { ...lignes[1]!, turn_usage: { reaction_at: "2:0", once: { tetes_reactives: "2:1" } } }];
    expect(await lancer()).toEqual([]);
  });

  it("un PNJ qui s'est rendu ne frappe pas", async () => {
    scene = { activeCombatId: "c", present: [], combatMinds: { combatId: "c", esprits: { b: { etat: "rendu" } } } };
    expect(await reculer("engaged")).toEqual([]);
  });
});

describe("V4-65 — Parade, une fois par round", () => {
  const parer = (total: number, naturel = 12, corpsACorps = true) =>
    paradeDuPnj(supabase, { campaignId: "camp", callerId: "u", targetId: "entity:b", total, naturel, critRange: 20, ca: 12, corpsACorps });

  it("pare un coup qui touchait de peu, et dépense sa réaction", async () => {
    expect(await parer(13)).toEqual({ fait: "le brigand réagit (Parade : +2 à la CA, 14) : le coup est paré.", ca: 14 });
    expect(ecritures).toEqual([{ id: "lb", turnUsage: { reaction_at: "2:0", once: {} } }]);
  });

  it("ne gaspille pas sa réaction quand elle ne change rien, ni contre un tir", async () => {
    expect(await parer(16)).toBeNull();
    expect(await parer(13, 12, false)).toBeNull();
    expect(ecritures).toEqual([]);
  });

  it("a déjà réagi ce round : ne pare plus", async () => {
    lignes = [pj(), bandit({ turn_usage: { reaction_at: "2:0", once: {} } })];
    expect(await parer(13)).toBeNull();
  });
});

describe("V4-65 — la concentration d'un PNJ touché", () => {
  const toucher = (degats: number, aTerre = false, joueur = false) =>
    jetsDeConcentrationDesPnj(supabase, { participants: lignes, coups: [{ participantId: "lb", degats, aTerre }], pcEntityIds: new Set(["pj"]), callerId: "u", joueur });

  it("rien sans concentration", async () => {
    expect(await toucher(5)).toEqual({ mj: [], publiques: [] });
  });

  it("un jet raté la rompt sur sa ligne ; les joueurs ne lisent que l'issue", async () => {
    lignes = [pj(), bandit({ concentration: { label: "Toile d'araignée" } })];
    naturels = [3];
    const r = await toucher(6);
    expect(r.mj).toEqual(["le brigand perd sa concentration sur Toile d'araignée (Constitution : 4 (dé : 3) contre DD 10)."]);
    expect(r.publiques).toEqual(["le brigand perd sa concentration sur Toile d'araignée."]);
    expect(patchs).toEqual([{ participantId: "lb", patch: { concentration: null }, actorUserId: "u", note: "Concentration rompue" }]);
  });

  it("un jet réussi la garde ; à 0 PV elle tombe sans jet", async () => {
    lignes = [pj(), bandit({ concentration: { label: "Toile d'araignée" } })];
    naturels = [15];
    expect((await toucher(6)).publiques).toEqual(["le brigand garde sa concentration sur Toile d'araignée."]);
    expect(patchs).toEqual([]);
    expect((await toucher(12, true)).publiques).toEqual(["le brigand tombe à 0 PV : sa concentration sur Toile d'araignée est rompue."]);
  });

  it("un joueur qui frappe à la table laisse le jet au MJ", async () => {
    lignes = [pj(), bandit({ concentration: { label: "Toile d'araignée" } })];
    expect((await toucher(22, false, true)).publiques).toEqual(["le brigand est touché pendant sa concentration sur Toile d'araignée : jet de Constitution DD 11 à faire par le MJ."]);
    expect(patchs).toEqual([]);
  });
});

describe("V4-65 — Bouclier contre une attaque d'opportunité", () => {
  const deux = () => [pj(), bandit(), ligne({ id: "lb2", entity_id: "b2", label: "l'autre brigand" })];
  const reculerDeDeux = () =>
    opportunitesContreLePj(supabase, {
      campaignId: "camp",
      callerId: "u",
      combatId: "c",
      pcEntityId: "pj",
      locale: "fr",
      depart: { kind: "zones", avant: new Map([["b", "engaged"], ["b2", "engaged"]]), apres: new Map([["b", "near"], ["b2", "near"]]) },
    });

  it("un coup qui touche ouvre la fenêtre : il attend, le suivant aussi, rien n'est infligé", async () => {
    lignes = deux();
    reaction = { kind: "window", windowId: "w1" };
    naturels = [15, 4];
    const faits = await reculerDeDeux();
    expect(faits).toEqual(["Kaëlis quitte l'allonge de le brigand : attaque d'opportunité avec Cimeterre, 18 (dé : 15) contre CA 14 : le coup attend la réaction de Kaëlis."]);
    expect(fenetres[0]).toMatchObject({ pnjParticipantId: "lb", total: 18, ac: 14, opportunite: { degats: 5, restants: ["lb2"] } });
    expect(effets).toEqual([]);
    // La réaction du brigand est dépensée ; l'autre n'a pas encore frappé.
    expect(ecritures.map((e) => e.id)).toEqual(["lb"]);
  });

  it("la réaction change le coup sans fenêtre (automatique) : raté, rien d'infligé", async () => {
    reaction = { kind: "continue", touche: false };
    naturels = [15];
    const faits = await reculer("engaged");
    expect(faits[0]).toBe("Kaëlis quitte l'allonge de le brigand : attaque d'opportunité avec Cimeterre, 18 (dé : 15) contre CA 14 — raté.");
    expect(effets).toEqual([]);
  });

  it("la reprise : Bouclier fait rater le coup, puis l'autre brigand frappe ; tout s'écrit au journal", async () => {
    lignes = [pj(), bandit({ turn_usage: { reaction_at: "2:0", once: {} } }), ligne({ id: "lb2", entity_id: "b2", label: "l'autre brigand" })];
    naturels = [16, 3];
    const faits = await reprendreOpportunites(supabase, {
      campaignId: "camp",
      callerId: "u",
      locale: "fr",
      pcEntityId: "pj",
      touche: false,
      opportunite: { degats: 5, types: "tranchants", critique: false, phrase: "Kaëlis quitte l'allonge de le brigand : attaque d'opportunité avec Cimeterre, 18 (dé : 15) contre CA 14", restants: ["lb2"] },
    });
    expect(faits[0]).toBe("Kaëlis quitte l'allonge de le brigand : attaque d'opportunité avec Cimeterre, 18 (dé : 15) contre CA 14 — raté.");
    expect(faits[1]).toMatch(/^Kaëlis quitte l'allonge de l'autre brigand : attaque d'opportunité avec Cimeterre, 19 \(dé : 16\)/);
    expect(effets).toEqual([{ action: "deal_damage", who: "participant:lpj", amount: 4 }]);
    expect(journal[0]).toMatchObject({ source: "opportunity", changes_text: faits });
  });

  it("la reprise sans réaction : le coup suspendu porte ses dégâts", async () => {
    const faits = await reprendreOpportunites(supabase, {
      campaignId: "camp",
      callerId: "u",
      locale: "fr",
      pcEntityId: "pj",
      touche: true,
      opportunite: { degats: 5, types: "tranchants", critique: false, phrase: "Kaëlis quitte l'allonge de le brigand : attaque d'opportunité avec Cimeterre, 18 (dé : 15) contre CA 14", restants: [] },
    });
    expect(faits[0]).toBe("Kaëlis quitte l'allonge de le brigand : attaque d'opportunité avec Cimeterre, 18 (dé : 15) contre CA 14 — touché. Dégâts : 5 tranchants.");
    expect(effets).toEqual([{ action: "deal_damage", who: "participant:lpj", amount: 5 }]);
  });
});

describe("V4-176 — Détourner l'attaque (chef gobelin)", () => {
  const chef = (p: Partial<CombatParticipantRow> = {}) => ligne({ id: "lc", entity_id: "chef", label: "le chef gobelin", ...p });
  const detourner = () => detournerLAttaque(supabase, { campaignId: "camp", callerId: "u", targetId: "entity:chef" });

  it("sur le plan, un allié à 1,5 m prend sa place et devient la cible ; sa réaction est dépensée", async () => {
    lignes = [pj(), chef({ pos_x: 2, pos_y: 2 }), bandit({ pos_x: 3.5, pos_y: 2 })];
    const r = await detourner();
    expect(r?.fait).toBe("le chef gobelin réagit (Redirect Attack) : le brigand prend sa place et devient la cible de l'attaque.");
    expect(r?.cible.id).toBe("lb");
    expect(ecritures).toContainEqual({ id: "lc", turnUsage: { reaction_at: "2:0", once: {} } });
    expect(ecritures).toContainEqual({ id: "lc", position: { x: 3.5, y: 2 } });
    expect(ecritures).toContainEqual({ id: "lb", position: { x: 2, y: 2 } });
  });

  it("aucun allié à portée, ou trop grand : rien ne change", async () => {
    lignes = [pj(), chef({ pos_x: 2, pos_y: 2 }), bandit({ pos_x: 8, pos_y: 2 })];
    expect(await detourner()).toBeNull();
    lignes = [pj(), chef({ pos_x: 2, pos_y: 2 }), ligne({ id: "lo", entity_id: "ogre", label: "l'ogre", pos_x: 3, pos_y: 2 })];
    expect(await detourner()).toBeNull();
    expect(ecritures).toEqual([]);
  });

  it("sans plan, un allié dans la même zone que lui ; sa réaction déjà prise ce round : rien", async () => {
    scene = { activeCombatId: "c", present: [{ entityId: "chef", zone: "engaged" }, { entityId: "b", zone: "engaged" }] };
    lignes = [pj(), chef(), bandit()];
    expect((await detourner())?.cible.id).toBe("lb");
    lignes = [pj(), chef({ turn_usage: { reaction_at: "2:0", once: {} } }), bandit()];
    expect(await detourner()).toBeNull();
  });
});

describe("V4-176 — Sanctuaire contre l'attaque du personnage", () => {
  const attaquer = (saveBonus: number) => sanctuaireContreLePj(supabase, { campaignId: "camp", targetId: "entity:b", actorName: "Kaëlis", saveBonus });

  it("une sauvegarde de Sagesse ratée : l'attaque est perdue ; réussie, elle passe", async () => {
    scene = { activeCombatId: "c", present: [] };
    lignes = [pj(), bandit({ conditions: ["sanctuaire:lp:13"] })];
    naturels = [10];
    expect(await attaquer(0)).toEqual({ fait: "Le Sanctuaire du brigand retient Kaëlis (sauvegarde de Sagesse : 10 (dé : 10) contre DD 13) : l'attaque est perdue.", perdue: true });
    naturels = [10];
    expect((await attaquer(3))?.perdue).toBe(false);
  });

  it("sans Sanctuaire : rien", async () => {
    scene = { activeCombatId: "c", present: [] };
    lignes = [pj(), bandit()];
    expect(await attaquer(0)).toBeNull();
  });
});

describe("V4-184 — Poursuite du nalfeshnie", () => {
  const salle = { width: 40, depth: 10, exits: [], furniture: [], unplaced: [] };
  const nalf = (p: Partial<CombatParticipantRow> = {}) => ligne({ id: "ln", entity_id: "nalf", label: "le nalfeshnie", pos_x: 2, pos_y: 5, ...p });
  const poursuivre = (apres: { x: number; y: number }) =>
    poursuitesContreLePj(supabase, { campaignId: "camp", callerId: "u", combatId: "c", pcEntityId: "pj", apres, at: { lpj: { x: 10, y: 5 }, ln: { x: 2, y: 5 } }, plan: salle, scene: { activeCombatId: "c", present: [] } as never });

  it("le personnage finit son pas à 20 m : le nalfeshnie se téléporte à 3 m de lui au plus, réaction dépensée", async () => {
    lignes = [pj(), nalf()];
    const r = await poursuivre({ x: 22, y: 5 });
    expect(r.faits).toEqual(["le nalfeshnie réagit (Pursuit) et se téléporte à côté de Kaëlis."]);
    const arrivee = r.places.ln!;
    expect(Math.hypot(arrivee.x - 22, arrivee.y - 5)).toBeLessThanOrEqual(3.01);
    expect(ecritures).toContainEqual({ id: "ln", turnUsage: { reaction_at: "2:0", once: {} } });
    expect(ecritures).toContainEqual({ id: "ln", position: arrivee });
  });

  it("déjà à 3 m, trop loin, ou sa réaction prise : il ne bouge pas", async () => {
    lignes = [pj(), nalf()];
    expect((await poursuivre({ x: 4, y: 5 })).faits).toEqual([]);
    expect((await poursuivre({ x: 39, y: 5 })).faits).toEqual([]);
    lignes = [pj(), nalf({ turn_usage: { reaction_at: "2:0", once: {} } })];
    expect((await poursuivre({ x: 22, y: 5 })).faits).toEqual([]);
    lignes = [pj(), bandit({ pos_x: 2, pos_y: 5 })];
    expect((await poursuivre({ x: 22, y: 5 })).faits).toEqual([]);
    expect(ecritures).toEqual([]);
  });
});

describe("V4-184 — Dévier le projectile (géant de pierre)", () => {
  const geant = (p: Partial<CombatParticipantRow> = {}) => ligne({ id: "lg", entity_id: "geant", label: "le géant de pierre", ...p });
  const tir = (degats: number, type: string | null = "piercing") =>
    devierLeProjectile(supabase, { campaignId: "camp", callerId: "u", targetId: "participant:lg", degats, aDistance: true, type, tireur: { cle: "pj", nom: "Kaëlis", sauvegardeDex: 2 } });

  it("réduit les dégâts d'un tir de 1d10 + 6 ; réaction et recharge dépensées", async () => {
    lignes = [pj(), geant()];
    naturels = [5];
    const r = await tir(15);
    expect(r?.degats).toBe(4);
    expect(r?.faits).toEqual(["le géant de pierre réagit (Deflect Missile (Recharge 5-6)) : il dévie le projectile, les dégâts baissent de 11 (15 → 4)."]);
    expect(r?.effets).toEqual([]);
    expect(ecritures).toContainEqual({ id: "lg", turnUsage: { reaction_at: "2:0", once: {} } });
    expect(ecritures).toContainEqual({ id: "lg", resourcesUsed: { "deflect-missile": 1 } });
  });

  it("réduits à 0 : il renvoie la force du coup, sauvegarde de Dextérité ratée, dégâts de force sur le tireur", async () => {
    lignes = [pj(), geant()];
    naturels = [5, 3, 4];
    const r = await tir(9);
    expect(r?.degats).toBe(0);
    expect(r?.faits[1]).toBe("Il renvoie la force du coup sur Kaëlis (sauvegarde de Dextérité : 5 (dé : 3) contre DD 17) : ratée, 10 dégâts de force.");
    expect(r?.effets).toEqual([{ action: "deal_damage", who: "pj", amount: 10, damage_type: "force" }]);
  });

  it("recharge dépensée, réaction prise, type non dévié : rien", async () => {
    lignes = [pj(), geant({ resources_used: { "deflect-missile": 1 } })];
    expect(await tir(15)).toBeNull();
    lignes = [pj(), geant({ turn_usage: { reaction_at: "2:0", once: {} } })];
    expect(await tir(15)).toBeNull();
    lignes = [pj(), geant()];
    expect(await tir(15, "fire")).toBeNull();
    expect(ecritures).toEqual([]);
  });
});
