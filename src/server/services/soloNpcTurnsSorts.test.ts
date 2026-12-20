import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";

/**
 * V4-147 — un sort de PNJ qui repousse (Vague tonnante, brique C11) : ceux qui
 * ratent la sauvegarde reculent de 3 m, sur le plan ou d'une zone, sans limite
 * de taille. La base est simulée, le dé fait toujours 10.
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
const INCANTATION = { name: "Spellcasting", text: "The mage casts one of the following spells, using Intelligence as the spellcasting ability (spell save DC 14, +6 to hit with spell attacks): 2/Day each: Thunderwave" };
let epee = DAGUE;
let effetsEnBase: { id: string; entity_id: null; combat_participant_id: string; source_key: string; payload: unknown }[] = [];
const effetsPoses: { bearer: unknown; payload: unknown }[] = [];
const effetsRetires: string[] = [];
let effetsAppliques: { action: string; who?: string; key?: string }[] = [];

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
vi.mock("@/src/server/services/soloRollWindow", () => ({
  fenetreSurAttaqueDePnj: async () => ({ kind: "continue", touche: true }), fenetreSurDegatsDePnj: async (_s: unknown, p: FenetreDegats) => {
    fenetresDegats.push(p);
    return reponseDegats(p);
  },
}));
/** V4-173 : la fenêtre sur les dégâts du personnage (Défense du chasseur supérieure), ce qu'elle a reçu et ce qu'elle rend. */
type FenetreDegats = { degats: number; type?: string; horsAttaque?: boolean };
const fenetresDegats: FenetreDegats[] = [];
let reponseDegats: (p: FenetreDegats) => { kind: "window"; windowId: string } | { kind: "continue"; degats: number; names: string | null } = (p) => ({ kind: "continue", degats: p.degats, names: null });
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
  updateFeatureEffect: async () => undefined,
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
/** La Vague tonnante telle que l'import la lit (spell-effects-2024.json), avec ou sans recul. */
let recul = true;
/** V4-195 : le même sort lu comme une attaque de sort (Image miroir). */
let enAttaque = false;
vi.mock("@/src/server/services/npcSpellCasting", async (importOriginal) => {
  const vrai = await importOriginal<typeof import("./npcSpellCasting")>();
  const { effectsV1ToV2 } = await import("@/src/core/rules/spellForm");
  return {
    ...vrai,
    chargerSortsDesPnj: async () =>
      new Map([
        [
          "thunderwave",
          enAttaque
            ? {
                key: "thunderwave", nom: "Rayon de feu", niveau: 1, genre: "attack", sauvegarde: null, typeDegats: "fire", impose: false,
                effets: effectsV1ToV2({ effects: [{ id: "e1", damage_type: "fire", formula: { op: "dice", count: 2, faces: 10 }, attack: { range: "ranged" } }] }),
                scaling: undefined, zone: null,
              }
            : {
            key: "thunderwave", nom: "Vague tonnante", niveau: 1, genre: "save", composantes: ["V", "S"], sauvegarde: { caracteristique: "con", surReussite: "half" }, typeDegats: "thunder", impose: false,
            effets: effectsV1ToV2({ effects: [{ id: "e1", damage_type: "thunder", formula: { op: "dice", count: 2, faces: 8 }, save: { ability: "con", effect_on_success: "half" }, ...(recul ? { push: { metres: 3, direction: "away" } } : {}) }] }),
            scaling: undefined, zone: null,
          },
        ],
      ]),
  };
});
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: () => 9 } }));

const { jouerTourDesPnj } = await import("./soloNpcTurns");
const supabase = {} as SupabaseClient<Database>;

/** Constitution +0 : 10 contre DD 14, la sauvegarde rate. */
const pj = (): Ligne => ({ id: "p-pj", entity_id: "pj", label: "Ysolde", is_ally: true, initiative: 20, display_order: 0, hp_current: 60, hp_max: 60, ac: 13, conditions: [], pos_x: null, pos_y: null });
const mage = (): Ligne => ({ id: "p-garde", entity_id: "garde", label: "le mage", is_ally: false, initiative: 10, display_order: 1, hp_current: 11, hp_max: 11, ac: 12, conditions: [], pos_x: null, pos_y: null });
const jouer = () => jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });

beforeEach(() => {
  zone = "engaged";
  but = "vaincre";
  traits = [];
  recul = true;
  enAttaque = false;
  epee = DAGUE;
  effetsEnBase = [];
  effetsPoses.length = 0;
  effetsRetires.length = 0;
  effetsAppliques = [];
  lignes = [pj(), mage()];
  fenetresDegats.length = 0;
  reponseDegats = (p) => ({ kind: "continue", degats: p.degats, names: null });
});

describe("V4-147 — un sort de PNJ qui repousse", () => {
  it("Vague tonnante ratée : le personnage subit les dégâts et recule de 3 m", async () => {
    const faits = (await jouer()).join(" ");
    expect(faits).toContain("sauvegarde de Constitution DD 14");
    expect(faits).toContain("recule de 3 m.");
    expect(effetsAppliques.some((e) => e.action === "deal_damage" && e.who === "participant:p-pj")).toBe(true);
  });

  it("le même sort sans recul dans sa fiche : personne ne bouge", async () => {
    recul = false;
    const faits = (await jouer()).join(" ");
    expect(faits).toContain("sauvegarde de Constitution DD 14");
    expect(faits).not.toContain("recule");
  });
});

describe("V4-173 — des dégâts sans attaque sur le personnage ouvrent la fenêtre des réactions aux dégâts", () => {
  it("Vague tonnante : la fenêtre reçoit les dégâts du tonnerre, hors attaque ; ouverte, le tour attend sans les appliquer", async () => {
    reponseDegats = () => ({ kind: "window", windowId: "w1" });
    const faits = (await jouer()).join(" ");
    expect(fenetresDegats).toHaveLength(1);
    expect(fenetresDegats[0]).toMatchObject({ type: "thunder", horsAttaque: true });
    expect(faits).toContain("Ysolde peut réagir.");
    expect(effetsAppliques.some((e) => e.action === "deal_damage" && e.who === "participant:p-pj")).toBe(false);
  });

  it("une réaction jouée d'office (moitié) : les dégâts réduits sont appliqués", async () => {
    reponseDegats = (p) => ({ kind: "continue", degats: Math.floor(p.degats / 2), names: "Défense de chasseur supérieure" });
    const faits = (await jouer()).join(" ");
    expect(faits).toContain("Ysolde réagit (Défense de chasseur supérieure)");
    const coup = effetsAppliques.find((e) => e.action === "deal_damage" && e.who === "participant:p-pj") as { amount?: number } | undefined;
    expect(coup?.amount).toBe(Math.floor(fenetresDegats[0]!.degats / 2));
  });
});

describe("V4-195 — Image miroir contre un sort d'attaque de PNJ", () => {
  it("le sort touche : une réplique le prend, le personnage ne subit rien, une réplique de moins", async () => {
    const { effectToRow, instantiateDurableEffect } = await import("@/src/core/rules/durableEffects");
    const { zDurableEffect } = await import("@/src/core/schemas/rule-blocks/effectVocabulary");
    const MIROIR = zDurableEffect.parse({"id": "mirror-image", "label": {"fr": "Image miroir", "en": "Mirror Image"}, "conditions": [], "modifiers": [], "duration": {"unit": "minute", "amount": 1}, "concentration": false, "ends_on": [], "token": null, "duplicates": 3});
    const effet = instantiateDurableEffect(MIROIR, { bearer: "pj", source: "pj", activationId: "mirror-image", currentTurn: null, round: 1 });
    const row = effectToRow(effet, "mirror-image");
    effetsEnBase = [{ id: "fx1", entity_id: "pj", combat_participant_id: null, label: row.label, source_key: row.source_key, modifiers: row.modifiers, duration: row.duration, payload: row.payload } as never];
    enAttaque = true;
    const faits = (await jouer()).join(" ");
    expect(faits).toContain("une réplique de Ysolde prend le coup");
    expect(effetsAppliques.some((e) => e.action === "deal_damage" && e.who === "participant:p-pj")).toBe(false);
  });
});

describe("V4-195 — Lenteur : un sort à composante somatique peut échouer", () => {
  it("le mage ralenti : 25 % d'échec, le dé du serveur tombe dedans ; le sort ne part pas, son usage si", async () => {
    const { effectToRow, instantiateDurableEffect } = await import("@/src/core/rules/durableEffects");
    const lent = instantiateDurableEffect(
      { id: "slow", label: { fr: "Lenteur" }, conditions: [], modifiers: [{ target: "spell_failure.somatic", op: "set", value: 25 }], duration: { unit: "minute", amount: 1 }, concentration: true, ends_on: [], token: null },
      { bearer: "participant:p-garde", source: "pj", activationId: "slow", round: 1, currentTurn: null },
    );
    const row = effectToRow(lent, "slow");
    effetsEnBase = [{ id: "fx1", entity_id: null, combat_participant_id: "p-garde", ...row } as never];
    const faits = (await jouer()).join(" ");
    expect(faits).toContain("ses gestes trop lents le font échouer (25 % de chances)");
    expect(faits).not.toContain("sauvegarde de Constitution DD 14");
    expect(effetsAppliques.some((e) => e.action === "deal_damage" && e.who === "participant:p-pj")).toBe(false);
  });
});

// V4-198 : le repos long des PNJ lit leur agenda complet.
vi.mock("@/src/server/repos/lifeAgenda", () => ({ listActiveAgenda: async () => [] }));
