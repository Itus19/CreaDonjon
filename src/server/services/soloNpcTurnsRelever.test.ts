import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";

/**
 * V4-175 — les PNJ relèvent et désenvoûtent tous leurs alliés, pas seulement le
 * personnage : un compagnon mort (trois échecs), un compagnon sous un sort
 * adverse ; et un prêtre adverse relève les siens. La relève et la fin d'effet
 * sont simulées (leur logique a ses propres tests) ; on vérifie qui est visé.
 */

vi.mock("@/src/server/services/definitionsDEtats", async () => {
  const { SRD_CONDITION_EFFECTS } = await import("@/src/core/rules/etats");
  return { definitionsDEtatsDeLaCampagne: async () => SRD_CONDITION_EFFECTS, definitionsDEtatsDuRuleset: async () => SRD_CONDITION_EFFECTS };
});
vi.mock("server-only", () => ({}));
vi.mock("@/src/server/services/debutDeTour", () => ({ debutDuTourDuPersonnage: async () => [] }));

type Ligne = { id: string; entity_id: string; label: string; is_ally: boolean; initiative: number; display_order: number; hp_current: number; hp_max: number; ac: number; conditions: string[]; pos_x: null; pos_y: null };
let lignes: Ligne[] = [];
const zone = "engaged" as const;
const but = "vaincre" as const;
const traits: { name: string; text: string }[] = [];
const DAGUE = { name: "Dague", text: "Melee Attack Roll: +4, reach 1.5 m. Hit: 2 (1d4) piercing damage." };
let incantations: Record<string, string> = {};
let echecs: Record<string, number> = {};
let effetsEnBase: unknown[] = [];
const effetsPoses: { bearer: unknown; payload: unknown }[] = [];
const effetsRetires: string[] = [];
const releves: { targetId: string; casterId: string }[] = [];
const fins: { targetId: string | null; casterEntityId: string; resolu: unknown }[] = [];

vi.mock("@/src/server/repos/sceneStates", () => ({
  getSceneState: async () => ({
    activeCombatId: "c1",
    locationId: "cour",
    present: lignes.filter((l) => l.entity_id !== "pj").map((l) => ({ entityId: l.entity_id, zone })),
    time: { day: 1, hour: 12, minute: 0 },
    combatMinds: { combatId: "c1", agresseurId: "pj", cibleId: "garde", esprits: Object.fromEntries(lignes.filter((l) => !l.is_ally).map((l) => [l.entity_id, { but, protege: null, mod: 0, etat: "combat", testes: ["half_hp", "outnumbered", "ally_down"] }])) },
  }),
  putSceneState: async () => undefined,
}));
vi.mock("@/src/server/services/soloRollWindow", () => ({
  fenetreSurAttaqueDePnj: async () => ({ kind: "continue", touche: true }), fenetreSurDegatsDePnj: async (_s: unknown, p: FenetreDegats) => {
    fenetresDegats.push(p);
    return reponseDegats(p);
  },
}));
/** V4-173 : la fenêtre sur les dégâts du personnage (Défense du chasseur supérieure), ce qu'elle a reçu et ce qu'elle rend. */
type FenetreDegats = { degats: number; type?: string; horsAttaque?: boolean };
const fenetresDegats: FenetreDegats[] = [];
const reponseDegats: (p: FenetreDegats) => { kind: "window"; windowId: string } | { kind: "continue"; degats: number; names: string | null } = (p) => ({ kind: "continue", degats: p.degats, names: null });
vi.mock("@/src/server/repos/combats", () => ({
  getCombatById: async () => ({ id: "c1", status: "running", round: 1 }),
  listCombatParticipants: async () => lignes,
  updateCombat: async () => undefined,
  updateCombatParticipant: async () => ({}),
}));
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypeForEntities: async (_s: unknown, ids: string[]) =>
    ids.filter((id) => id !== "pj" && id !== "compagnon").map((id) => ({
      entity_id: id,
      data: {
        __v: 1, size: "Medium", creature_type: "Humanoid", ac: { value: 12 }, hp: { value: 11 }, speed: "9 m",
        abilities: { str: 12, dex: 12, con: 12, int: 10, wis: 10, cha: 10 }, traits, actions: [DAGUE, ...(incantations[id] ? [{ name: "Spellcasting", text: incantations[id] }] : [])], reactions: [], legendary_actions: [],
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
  applyResolvedEffects: async () => {
    return { changes: [] };
  },
}));
/** La fiche du personnage : Force +0, maîtrise +2 (DD de lutte 10), sauvegardes à +0. */
vi.mock("@/src/server/services/characterActions", () => ({
  resolveCharacterActionContext: async () => ({
    sheet: {
      size: { value: "medium", sources: [] },
      proficiencyBonus: 2,
      situationalModifiers: [],
      abilities: Object.fromEntries(["str", "dex", "con", "int", "wis", "cha"].map((c) => [c, { mod: 0 }])),
      concentrationKept: [], features: [], savingThrows: Object.fromEntries(["str", "dex", "con", "int", "wis", "cha"].map((c) => [c, { mod: 0 }])),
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
vi.mock("@/src/server/services/runtimeState", () => ({
  getEntityRuntimeState: async (_s: unknown, id: string) => ({ concentration: null, hp: { current: 0, max: 20, temp: 0 }, conditions: [], death_saves: { success: 0, fail: echecs[id] ?? 0 } }),
  applyRuntimeStateChange: async () => undefined,
}));
vi.mock("@/src/server/services/effectExpiry", () => ({ expireFeatureEffects: async () => [] }));
vi.mock("@/src/server/services/repeatSaves", () => ({ rollRepeatSavesAtTurnEnd: async () => [] }));
vi.mock("@/src/server/services/concentrationDesPnj", () => ({ jetsDeConcentration: async () => [] }));
/** Un dé qui fait toujours 10. */
vi.mock("@/src/server/services/bottesDesPnj", () => ({ armesAvecBottes: async () => [] }));
vi.mock("@/src/server/repos/entityFacetDiscoveries", () => ({ listFacetDiscoveries: async () => new Map() }));
vi.mock("@/src/server/services/tableSettings", () => ({ readTableSettings: async () => "not_found" }));
vi.mock("@/src/server/services/reactionsDuPj", () => ({ reactionsDuPj: async () => [] }));
const facettes: unknown[] = [];
vi.mock("@/src/server/services/facetDiscoveries", () => ({
  revealFacets: async (_s: unknown, p: unknown) => {
    facettes.push(p);
  },
}));
vi.mock("@/src/server/repos/campaigns", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/src/server/repos/campaigns")>()),
  getCampaignById: async () => ({ id: "camp", ruleset_id: "rs", world_id: "w" }),
}));
vi.mock("@/src/server/services/revelerReleverDissiperSolo", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./revelerReleverDissiperSolo")>()),
  releverUnMort: async (_s: unknown, p: { targetId: string; casterId: string; targetLabel: string }) => {
    releves.push({ targetId: p.targetId, casterId: p.casterId });
    return { ok: true, hp: 1, facts: [`${p.targetLabel} revient à la vie.`] };
  },
  finDEffetsSolo: async (_s: unknown, p: { targetId: string | null; casterEntityId: string; resolu: unknown }) => {
    fins.push(p);
    return ["Le sort prend fin."];
  },
}));
/** Retour à la vie et Dissipation de la magie, tels que l'import les lit (spell-effects-2024.json). */
vi.mock("@/src/server/services/npcSpellCasting", async (importOriginal) => {
  const vrai = await importOriginal<typeof import("./npcSpellCasting")>();
  const { zEffectsBlockData } = await import("@/src/core/schemas/rule-blocks/spellBlocks");
  const { spellSummary } = await import("@/src/core/rules/spellCast");
  const sort = (key: string, nom: string, niveau: number, effects: unknown[]) => {
    const effets = zEffectsBlockData.parse({ targets: { kind: "creature" }, effects, durable_effects: [], variants: null });
    return [key, { key, nom, niveau, genre: spellSummary(effets).genre, sauvegarde: null, typeDegats: null, impose: false, effets, scaling: undefined, zone: null }] as const;
  };
  return {
    ...vrai,
    chargerSortsDesPnj: async () =>
      new Map([
        sort("revivify", "Retour à la vie", 3, [{ action: "raise_dead", who: "target", within: { amount: 1, unit: "minute" }, hp: { op: "num", value: 1 } }]),
        sort("dispel-magic", "Dissipation de la magie", 3, [{ action: "end_effect", who: "target", spells: { max_level: { op: "ref", name: "slot.level" }, check_bonus: { op: "ref", name: "spell_mod" } }, which: "all" }]),
      ]),
  };
});
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: () => 9 } }));

const { jouerTourDesPnj } = await import("./soloNpcTurns");
const { effectToRow, effetDuRetour } = await import("@/src/core/rules/durableEffects");
/** Un effet de sort posé sur la fiche du compagnon par `source`, au niveau donné. */
const effetSur = (source: string, niveau: number) => {
  const e = { ...effetDuRetour({ bearer: "compagnon", source, ruleKey: "hold-person", malus: 0, round: 1 }), malusDuRetour: undefined };
  const row = effectToRow({ ...e, instanceId: "fx1", label: "Immobilisation de personne", conditions: ["paralyzed"], spellLevel: niveau, remainingRounds: 10 }, "hold-person");
  return { id: "fx1", entity_id: "compagnon", combat_participant_id: null, created_at: "2026-12-17T00:00:00Z", ...row };
};
const supabase = {} as SupabaseClient<Database>;

const ligne = (id: string, entity: string, label: string, allie: boolean, init: number, pv = 20): Ligne => ({
  id, entity_id: entity, label, is_ally: allie, initiative: init, display_order: init, hp_current: pv, hp_max: 20, ac: 12, conditions: [], pos_x: null, pos_y: null,
});
const LANCEUR = "The priest casts one of the following spells, using Wisdom as the spellcasting ability (spell save DC 13): 1/Day each: Revivify, Dispel Magic";
const jouer = () => jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });

beforeEach(() => {
  incantations = {};
  echecs = {};
  effetsEnBase = [];
  effetsPoses.length = 0;
  effetsRetires.length = 0;
  releves.length = 0;
  fins.length = 0;
});

describe("V4-175 — les PNJ relèvent tous leurs alliés", () => {
  it("un prêtre allié relève le compagnon mort (trois échecs), pas seulement le personnage", async () => {
    incantations = { pretre: LANCEUR };
    echecs = { compagnon: 3 };
    lignes = [ligne("p-pj", "pj", "Ysolde", true, 30), ligne("p-comp", "compagnon", "Frère Aldric", true, 25, 0), ligne("p-pretre", "pretre", "Mère Ilse", true, 15), ligne("p-garde", "garde", "le garde", false, 10)];
    const faits = (await jouer()).join(" ");
    expect(releves).toEqual([{ targetId: "participant:p-comp", casterId: "pretre" }]);
    expect(faits).toContain("Mère Ilse lance Retour à la vie sur Frère Aldric.");
  });

  it("un PNJ à fiche de stats à 0 PV, sans jets contre la mort, est à terre et non mort : personne ne le relève", async () => {
    incantations = { pretre: LANCEUR };
    lignes = [ligne("p-pj", "pj", "Ysolde", true, 30), ligne("p-ecuyer", "ecuyer", "l'écuyer", true, 25, 0), ligne("p-pretre", "pretre", "Mère Ilse", true, 15), ligne("p-garde", "garde", "le garde", false, 10)];
    await jouer();
    expect(releves).toEqual([]);
  });

  it("un prêtre adverse relève l'un des siens", async () => {
    incantations = { pretre: LANCEUR };
    echecs = { sergent: 3 };
    lignes = [ligne("p-pj", "pj", "Ysolde", true, 30), ligne("p-sergent", "sergent", "le sergent", false, 25, 0), ligne("p-pretre", "pretre", "le prêtre noir", false, 15), ligne("p-garde", "garde", "le garde", false, 10)];
    await jouer();
    expect(releves).toEqual([{ targetId: "participant:p-sergent", casterId: "pretre" }]);
  });
});

describe("V4-175 — les PNJ dissipent les sorts adverses sur tous leurs alliés", () => {
  it("Dissipation de la magie sur le compagnon tenu par un sort du garde", async () => {
    incantations = { pretre: LANCEUR };
    effetsEnBase = [effetSur("garde", 2)];
    lignes = [ligne("p-pj", "pj", "Ysolde", true, 30), ligne("p-comp", "compagnon", "Frère Aldric", true, 25), ligne("p-pretre", "pretre", "Mère Ilse", true, 15), ligne("p-garde", "garde", "le garde", false, 10)];
    const faits = (await jouer()).join(" ");
    expect(fins.map((f) => [f.targetId, f.casterEntityId])).toEqual([["participant:p-comp", "pretre"]]);
    expect(faits).toContain("Mère Ilse lance Dissipation de la magie sur Frère Aldric.");
  });

  it("un sort posé par un allié n'est pas levé", async () => {
    incantations = { pretre: LANCEUR };
    effetsEnBase = [effetSur("pj", 1)];
    lignes = [ligne("p-pj", "pj", "Ysolde", true, 30), ligne("p-comp", "compagnon", "Frère Aldric", true, 25), ligne("p-pretre", "pretre", "Mère Ilse", true, 15), ligne("p-garde", "garde", "le garde", false, 10)];
    await jouer();
    expect(fins).toEqual([]);
  });
});

describe("V4-175 — le malus du retour pèse sur les jets d'un PNJ", () => {
  const retour = (revenuA?: { day: number; hour: number; minute: number }) => {
    const row = effectToRow(effetDuRetour({ bearer: "participant:p-garde", source: "pretre", ruleKey: "raise-dead", malus: 4, round: null, ...(revenuA ? { revenuA } : {}) }), "raise-dead");
    return { id: "fx-retour", entity_id: null, combat_participant_id: "p-garde", created_at: "2026-12-17T00:00:00Z", ...row };
  };
  const lignesDuDuel = () => [ligne("p-pj", "pj", "Ysolde", true, 30), ligne("p-garde", "garde", "le garde", false, 10)];
  it("revenu le jour même : –4 à son attaque (14 devient 10, raté contre CA 12)", async () => {
    lignes = lignesDuDuel();
    expect((await jouer()).join(" ")).toContain("Dague : 14 (dé : 10)");
    effetsEnBase = [retour({ day: 1, hour: 8, minute: 0 })];
    expect((await jouer()).join(" ")).toContain("Dague : 10 (dé : 10) contre CA 12 — raté");
  });
  it("revenu la veille (un jour de jeu entier) : –3", async () => {
    lignes = lignesDuDuel();
    effetsEnBase = [retour({ day: 0, hour: 0, minute: 0 })];
    // Revenu au jour 0 à minuit ; la scène est au jour 1 à midi : un jour entier, –3.
    expect((await jouer()).join(" ")).toContain("Dague : 11 (dé : 10)");
  });
});

// V4-198 : le repos long des PNJ lit leur agenda complet.
vi.mock("@/src/server/repos/lifeAgenda", () => ({ listActiveAgenda: async () => [] }));
