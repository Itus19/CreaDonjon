import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";

/**
 * V4-114 (C18) — un PNJ lance Injonction : l'ordre suit son but de combat, et
 * l'effet qui le porte se range sur l'entité du personnage qui a raté. Il ne le
 * relance pas sur un personnage qui suit déjà un ordre. La base est simulée,
 * le dé fait toujours 10.
 */

// V4-124 : les états du ruleset, sans base : ceux du SRD.
vi.mock("@/src/server/services/definitionsDEtats", async () => {
  const { SRD_CONDITION_EFFECTS } = await import("@/src/core/rules/etats");
  return { definitionsDEtatsDeLaCampagne: async () => SRD_CONDITION_EFFECTS, definitionsDEtatsDuRuleset: async () => SRD_CONDITION_EFFECTS };
});
vi.mock("server-only", () => ({}));
vi.mock("@/src/server/services/debutDeTour", () => ({ debutDuTourDuPersonnage: async () => [] }));

type Ligne = { id: string; entity_id: string; label: string; is_ally: boolean; initiative: number; display_order: number; hp_current: number; hp_max: number; ac: number; conditions: string[]; pos_x: null; pos_y: null };
let lignes: Ligne[] = [];
let zone: "engaged" | "near" = "engaged";
let but: "arreter" | "survivre" | "vaincre" = "vaincre";
let traits: { name: string; text: string }[] = [];
const DAGUE = { name: "Dague", text: "Melee Attack Roll: +4, reach 1.5 m. Hit: 2 (1d4) piercing damage." };
const INCANTATION = { name: "Spellcasting", text: "The mage casts one of the following spells, using Intelligence as the spellcasting ability (spell save DC 14): 2/Day each: Dominate Beast, Command" };
let epee = DAGUE;
let effetsEnBase: { id: string; label: string; entity_id: string | null; combat_participant_id: string | null; source_key: string; modifiers: unknown; duration: unknown; payload: unknown }[] = [];
const effetsPoses: { bearer: unknown; payload: unknown }[] = [];
const effetsRetires: string[] = [];
let effetsAppliques: { action: string; who?: string; key?: string }[] = [];
export const lus = () => effetsAppliques;

vi.mock("@/src/server/repos/sceneStates", () => ({
  getSceneState: async () => ({
    activeCombatId: "c1",
    locationId: "cour",
    present: lignes.filter((l) => !l.is_ally).map((l) => ({ entityId: l.entity_id, zone })),
    time: { day: 1, hour: 12, minute: 0 },
    combatMinds: { combatId: "c1", agresseurId: "pj", cibleId: "garde", esprits: Object.fromEntries(lignes.filter((l) => !l.is_ally).map((l) => [l.entity_id, { but, protege: null, mod: 0, etat: "combat", testes: ["half_hp", "outnumbered", "ally_down"] }])) },
  }),
  putSceneState: async () => undefined,
}));
vi.mock("@/src/server/services/soloRollWindow", () => ({ fenetreSurAttaqueDePnj: async () => ({ kind: "continue", touche: true }), fenetreSurDegatsDePnj: async () => ({ kind: "continue" }) }));
vi.mock("@/src/server/repos/combats", () => ({
  getCombatById: async () => ({ id: "c1", status: "running", round: 1 }),
  listCombatParticipants: async () => lignes,
  updateCombat: async () => undefined,
  updateCombatParticipant: async () => ({}),
}));
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypeForEntities: async (_s: unknown, ids: string[]) =>
    ids.filter((id) => id !== "pj").map((id) => ({
      entity_id: id,
      data: {
        __v: 1, size: "Medium", creature_type: "Humanoid", ac: { value: 12 }, hp: { value: 11 }, speed: "9 m",
        abilities: { str: 12, dex: 12, con: 12, int: 10, wis: 10, cha: 10 }, traits, actions: [epee, INCANTATION], reactions: [], legendary_actions: [],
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
  applyResolvedEffects: async (_s: unknown, p: { effects: typeof effetsAppliques }) => {
    effetsAppliques = p.effects;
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
      features: [],
      savingThrows: Object.fromEntries(["str", "dex", "con", "int", "wis", "cha"].map((c) => [c, { mod: 0 }])),
    },
  }),
}));
vi.mock("@/src/server/services/sessions", () => ({ getOrOpenSessionForCampaign: async () => "s1" }));
vi.mock("@/src/server/repos/sessions", () => ({ insertSessionEvent: async () => ({ id: "e1" }), nextEventSeq: async () => 1 }));
vi.mock("@/src/server/repos/activeEffects", () => ({
  listFeatureEffectsForBearers: async () => effetsEnBase,
  insertFeatureEffect: async (_s: unknown, p: { bearer: unknown; payload: unknown }) => {
    effetsPoses.push(p);
    return { id: `e${effetsPoses.length}` };
  },
  deleteFeatureEffect: async (_s: unknown, id: string) => {
    effetsRetires.push(id);
  },
}));
vi.mock("@/src/server/services/runtimeState", () => ({ getEntityRuntimeState: async () => ({ concentration: null }), applyRuntimeStateChange: async () => undefined }));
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
/** Injonction telle que l'import la lit (spell-effects-2024.json). */
vi.mock("@/src/server/services/npcSpellCasting", async (importOriginal) => {
  const vrai = await importOriginal<typeof import("./npcSpellCasting")>();
  const { readFileSync } = await import("node:fs");
  const { resolve } = await import("node:path");
  const { zEffectsBlockData } = await import("@/src/core/schemas/rule-blocks/blocks");
  const sorts = JSON.parse(readFileSync(resolve(process.cwd(), "data/srd/spell-effects-2024.json"), "utf-8")) as Record<string, { payload?: unknown }>;
  return {
    ...vrai,
    chargerSortsDesPnj: async () =>
      new Map([
        // V4-180 : Domination de bête d'abord ; le personnage n'est pas une bête, le PNJ ne la lance pas.
        ["dominate-beast", { key: "dominate-beast", nom: "Domination de bête", niveau: 4, genre: "save", sauvegarde: { caracteristique: "wis", surReussite: "none" }, typeDegats: undefined, impose: false, effets: zEffectsBlockData.parse(sorts["dominate-beast"]?.payload), scaling: undefined, zone: null }],
        ["command", { key: "command", nom: "Injonction", niveau: 1, genre: "save", sauvegarde: { caracteristique: "wis", surReussite: "none" }, typeDegats: undefined, impose: false, effets: zEffectsBlockData.parse(sorts.command?.payload), scaling: undefined, zone: null }],
      ]),
  };
});
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: () => 9 } }));

const { jouerTourDesPnj } = await import("./soloNpcTurns");
const supabase = {} as SupabaseClient<Database>;

/** Sagesse +0 : 10 contre DD 14, la sauvegarde rate. */
const pj = (): Ligne => ({ id: "p-pj", entity_id: "pj", label: "Ysolde", is_ally: true, initiative: 20, display_order: 0, hp_current: 60, hp_max: 60, ac: 13, conditions: [], pos_x: null, pos_y: null });
const pretre = (): Ligne => ({ id: "p-garde", entity_id: "garde", label: "le prêtre", is_ally: false, initiative: 10, display_order: 1, hp_current: 11, hp_max: 11, ac: 12, conditions: [], pos_x: null, pos_y: null });
const jouer = () => jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });

beforeEach(() => {
  zone = "engaged";
  but = "vaincre";
  traits = [];
  epee = DAGUE;
  effetsEnBase = [];
  effetsPoses.length = 0;
  effetsRetires.length = 0;
  effetsAppliques = [];
  lignes = [pj(), pretre()];
});

describe("V4-114 — un PNJ lance Injonction", () => {
  it("qui veut vaincre ordonne « À terre » ; l'ordre se range sur l'entité du personnage", async () => {
    const faits = (await jouer()).join(" ");
    expect(faits).toContain("« À terre »");
    expect(faits).toContain("Ysolde suivra l'ordre à son prochain tour.");
    expect(effetsPoses).toHaveLength(1);
    expect(effetsPoses[0]!.bearer).toEqual({ entityId: "pj" });
    expect((effetsPoses[0]!.payload as { conduct?: unknown; source?: string }).conduct).toEqual({ order: "grovel" });
    expect((effetsPoses[0]!.payload as { source?: string }).source).toBe("participant:p-garde");
  });

  it("le personnage suit déjà un ordre : le PNJ frappe au lieu de le relancer", async () => {
    effetsEnBase = [
      {
        id: "x1",
        label: "Injonction",
        entity_id: "pj",
        combat_participant_id: null,
        source_key: "command",
        modifiers: [],
        duration: { remainingRounds: null, untilTurnEnd: { actor: "p-pj", left: 1 }, untilRest: false },
        payload: { effectId: "command-halt", activationId: "command", source: "participant:p-garde", conditions: [], endsOn: [], concentration: false, tokenGrants: null, tokenUsesLeft: 0, startedRound: 1, conduct: { order: "halt" } },
      },
    ];
    const faits = (await jouer()).join(" ");
    expect(faits).not.toContain("Injonction");
    expect(faits).toContain("Dague");
    expect(effetsPoses).toHaveLength(0);
  });
});

describe("V4-180 — le personnage dominé par un PNJ", () => {
  it("le PNJ ne frappe plus le personnage qui se bat pour son camp", async () => {
    effetsEnBase = [
      {
        id: "x2",
        label: "Domination",
        entity_id: "pj",
        combat_participant_id: null,
        source_key: "dominate-person",
        modifiers: [],
        duration: { remainingRounds: 10, untilTurnEnd: null, untilRest: false },
        payload: { effectId: "dominate-person", activationId: "dominate-person", source: "participant:p-garde", conditions: ["charmed"], endsOn: [], concentration: true, tokenGrants: null, tokenUsesLeft: 0, startedRound: 1, conduct: { order: "serve" } },
      },
    ];
    const faits = (await jouer()).join(" ");
    expect(faits).not.toContain("Dague");
    expect(effetsPoses).toHaveLength(0);
  });
});

// V4-198 : le repos long des PNJ lit leur agenda complet.
vi.mock("@/src/server/repos/lifeAgenda", () => ({ listActiveAgenda: async () => [] }));
