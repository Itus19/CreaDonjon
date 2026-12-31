import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";

/**
 * V4-177 — un compagnon bâti comme un personnage (sans fiche allégée) joue
 * son tour avec le profil tiré de sa fiche : il soigne un allié en péril,
 * sinon frappe. La base est simulée, le dé fait toujours 10.
 */

// V4-124 : les états du ruleset, sans base : ceux du SRD.
vi.mock("@/src/server/services/definitionsDEtats", async () => {
  const { SRD_CONDITION_EFFECTS } = await import("@/src/core/rules/etats");
  return { definitionsDEtatsDeLaCampagne: async () => SRD_CONDITION_EFFECTS, definitionsDEtatsDuRuleset: async () => SRD_CONDITION_EFFECTS };
});
vi.mock("server-only", () => ({}));
vi.mock("@/src/server/services/debutDeTour", () => ({ debutDuTourDuPersonnage: async () => [] }));

type Ligne = { id: string; entity_id: string; label: string; is_ally: boolean; initiative: number; display_order: number; hp_current: number; hp_max: number; ac: number; conditions: string[]; pos_x: null; pos_y: null; stealth_total?: number | null };
let lignes: Ligne[] = [];
const compteur = { n: 0 };
let zone: "engaged" | "near" | "far" = "engaged";
let but: "arreter" | "survivre" | "vaincre" = "vaincre";
let traits: { name: string; text: string }[] = [];
let actions: { name: string; text: string; play?: unknown }[] = [];
let skills: Record<string, number> = {};
let typeDuGarde = "Humanoid";
let defenses: Record<string, string[]> | undefined;
let effetsEnBase: { id: string; entity_id: null; combat_participant_id: string; source_key: string; payload: unknown }[] = [];
const effetsPoses: { bearer: unknown; payload: unknown }[] = [];
const effetsRetires: string[] = [];
let effetsAppliques: { action: string; who?: string; key?: string }[] = [];

vi.mock("@/src/server/repos/sceneStates", () => ({
  getSceneState: async () => ({
    activeCombatId: "c1",
    locationId: "cour",
    present: lignes.filter((l) => l.entity_id !== "pj").map((l) => ({ entityId: l.entity_id, zone })),
    time: { day: 1, hour: 12, minute: 0 },
    combatMinds: { combatId: "c1", agresseurId: "pj", cibleId: "garde", esprits: Object.fromEntries(lignes.filter((l) => !l.is_ally).map((l) => [l.entity_id, { but, protege: null, mod: 0, etat: "combat", testes: ["half_hp", "outnumbered", "ally_down"] }])) },
  }),
  putSceneState: async () => void compteur.n++,
}));
vi.mock("@/src/server/services/soloRollWindow", () => ({
  fenetreSurAttaqueDePnj: async () => ({ kind: "continue", touche: true }),
  fenetreSurDegatsDePnj: async (_s: unknown, p: { degats: number }) => ({ kind: "continue", degats: p.degats, names: null }),
  fenetreSurTestDePnj: async (_s: unknown, p: { total: number; dc: number }) => ({ kind: "continue", reussi: p.total >= p.dc, names: null }),
  fenetreSurSauvegardeDuPj: async (_s: unknown, p: { total: number; dc: number }) => ({ kind: "continue", reussi: p.total >= p.dc, names: null }),
}));
vi.mock("@/src/server/repos/combats", () => ({
  getCombatById: async () => ({ id: "c1", status: "running", round: 1 }),
  listCombatParticipants: async () => (compteur.n++, lignes),
  updateCombat: async () => undefined,
  updateCombatParticipant: async () => (compteur.n++, {}),
}));
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypeForEntities: async (_s: unknown, ids: string[]) =>
    ids.filter((id) => id !== "pj").map((id) => ({
      entity_id: id,
      data: {
        __v: 1, size: "Medium", creature_type: typeDuGarde, ac: { value: 12 }, hp: { value: 11 }, speed: "9 m",
        abilities: { str: 12, dex: 12, con: 12, int: 10, wis: 10, cha: 10 }, traits, actions, skills, reactions: [], legendary_actions: [],
        ...(defenses ? { defenses } : {}),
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
    compteur.n += 2;
    effetsAppliques = p.effects;
    return { changes: [] };
  },
}));
/** La fiche du personnage : Force +0, maîtrise +2 (DD de lutte 10), sauvegardes à +0. */
vi.mock("@/src/server/services/characterActions", () => ({
  resolveCharacterActionContext: async () => ({
    sheet: {
      features: [], situationalModifiers: [], conditionImmunities: [], damageResistances: [],
      proficiencyBonus: 2,
      abilities: Object.fromEntries(["str", "dex", "con", "int", "wis", "cha"].map((c) => [c, { mod: 0 }])),
      savingThrows: Object.fromEntries(["str", "dex", "con", "int", "wis", "cha"].map((c) => [c, { mod: 0 }])),
      passives: { perception: { value: 10 } },
    },
  }),
}));
vi.mock("@/src/server/services/sessions", () => ({ getOrOpenSessionForCampaign: async () => "s1" }));
vi.mock("@/src/server/repos/sessions", () => ({ insertSessionEvent: async () => (compteur.n++, { id: "e1" }), nextEventSeq: async () => 1 }));
vi.mock("@/src/server/repos/activeEffects", () => ({
  listFeatureEffectsForBearers: async () => effetsEnBase,
  insertFeatureEffect: async (_s: unknown, p: { bearer: unknown; payload: unknown }) => {
    effetsPoses.push(p);
  },
  deleteFeatureEffect: async (_s: unknown, id: string) => {
    effetsRetires.push(id);
  },
}));
const etatsEcrits: { entityId: string; patch: unknown }[] = [];
vi.mock("@/src/server/services/runtimeState", () => ({
  getEntityRuntimeState: async () => ({ concentration: null }),
  applyRuntimeStateChange: async (_s: unknown, p: { entityId: string; patch: unknown }) => {
    etatsEcrits.push({ entityId: p.entityId, patch: p.patch });
  },
}));
const activations: { ruleKey: string; activationId: string; variantId: string | null; targetParticipantIds: readonly string[] }[] = [];
vi.mock("@/src/server/services/featureActivation", () => ({
  activateFeature: async (_s: unknown, p: { ruleKey: string; activationId: string; variantId: string | null; targetParticipantIds: readonly string[] }) => {
    activations.push(p);
    if (p.ruleKey === "fighter-second-wind") {
      // Le Second souffle rend 9 PV au compagnon : l'état de jeu recopie ses PV sur sa ligne.
      lignes = lignes.map((l) => (l.entity_id === "compagnon" ? { ...l, hp_current: l.hp_current + 9 } : l));
      return { ok: true, changes: ["Frère Aldric récupère 9 PV."], applied: [], used: {}, overBudget: false, targets: [] };
    }
    if (p.activationId === "turn-undead") {
      lignes = lignes.map((l) => (p.targetParticipantIds.includes(l.id) ? { ...l, conditions: [...l.conditions, "frightened", "incapacitated"] } : l));
      return { ok: true, changes: ["le gobelin rate sa sauvegarde : renvoyé."], applied: [], used: {}, overBudget: false, targets: [] };
    }
    if (p.activationId === "divine-spark") {
      lignes = lignes.map((l) => (p.targetParticipantIds.includes(l.id) ? { ...l, hp_current: l.hp_current - 12 } : l));
      return { ok: true, changes: ["le gobelin subit 12 dégâts."], applied: [], used: {}, overBudget: false, targets: [] };
    }
    return { ok: true, changes: [], applied: [], used: {}, overBudget: false, targets: [] };
  },
}));
vi.mock("@/src/server/services/effectExpiry", () => ({ expireFeatureEffects: async () => [] }));
vi.mock("@/src/server/services/repeatSaves", () => ({ rollRepeatSavesAtTurnEnd: async () => [] }));
vi.mock("@/src/server/services/concentrationDesPnj", () => ({ jetsDeConcentration: async () => [] }));
/** Un dé qui fait toujours 10. */
vi.mock("@/src/server/services/bottesDesPnj", () => ({
  armesAvecBottes: async () => [
    { noms: ["Longsword", "Épée longue"], botte: "sap" },
    { noms: ["Greatsword", "Épée à deux mains"], botte: "graze" },
    { noms: ["Warhammer", "Marteau de guerre"], botte: "push" },
    { noms: ["Maul", "Maillet d'armes"], botte: "topple" },
    { noms: ["Longbow", "Arc long"], botte: "slow" },
  ],
}));
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: () => 9 } }));

vi.mock("@/src/server/repos/entityFacetDiscoveries", () => ({ listFacetDiscoveries: async () => new Map() }));
vi.mock("@/src/server/services/tableSettings", () => ({ readTableSettings: async () => "not_found" }));
vi.mock("@/src/server/services/reactionsDuPj", () => ({ reactionsDuPj: async () => [] }));
vi.mock("@/src/server/services/facetDiscoveries", () => ({ revealFacets: async () => undefined }));
vi.mock("@/src/server/services/npcSpellCasting", async (importOriginal) => {
  const vrai = await importOriginal<typeof import("./npcSpellCasting")>();
  const { effectsV1ToV2 } = await import("@/src/core/rules/spellForm");
  const { SPELL_MOD_REF: SPELL_MOD } = await import("@/src/core/rules/srdMapping");
  const sans = { sauvegarde: null, typeDegats: undefined, impose: false, scaling: undefined, zone: null };
  return {
    ...vrai,
    chargerSortsDesPnj: async () =>
      new Map([
        [
          "fireball",
          {
            key: "fireball", nom: "Boule de feu", niveau: 3, genre: "save", sauvegarde: { caracteristique: "dex", surReussite: "half" }, typeDegats: "fire", impose: false, scaling: undefined, zone: null, composantes: ["V", "S"],
            effets: { __v: 2, targets: { kind: "creature" }, effects: [{ action: "saving_throw", who: "target", ability: "dex", dc: { op: "num", value: 15 }, on_fail: [{ action: "deal_damage", who: "target", amount: { op: "dice", count: 8, faces: 6 }, damage_type: "fire" }], on_success: [{ action: "deal_damage", who: "target", amount: { op: "dice", count: 8, faces: 6 }, damage_type: "fire", half: true }] }], durable_effects: [], variants: null },
          },
        ],
        ["cure-wounds", { key: "cure-wounds", nom: "Soins", niveau: 1, genre: "heal", ...sans, effets: effectsV1ToV2({ effects: [{ id: "e1", formula: { op: "add", args: [{ op: "dice", count: 2, faces: 8 }, { op: "ref", name: SPELL_MOD }] } }] }) }],
      ]),
  };
});
/** Le profil du compagnon : ce que `profilDuCompagnon` tire d'une fiche de clerc ou de guerrier. */
let profil: ProfilDeCompagnon | null = null;
let restantes: Record<string, number> = {};
vi.mock("@/src/server/services/compagnonsAFiche", () => ({
  profilsDesCompagnonsAFiche: async (_s: unknown, p: { entityIds: string[] }) =>
    new Map(profil && p.entityIds.includes("compagnon") ? [["compagnon", { profil, usesFiche: {}, pacteFiche: 0, sheet: { situationalModifiers: [] }, armes: [], restantes }]] : []),
}));

import type { ProfilDeCompagnon } from "@/src/core/rules/compagnonAFiche";

const { jouerTourDesPnj } = await import("./soloNpcTurns");
const supabase = {} as SupabaseClient<Database>;

const pj = (pv = 20): Ligne => ({ id: "p-pj", entity_id: "pj", label: "Ysolde", is_ally: true, initiative: 20, display_order: 0, hp_current: pv, hp_max: 20, ac: 13, conditions: [], pos_x: null, pos_y: null });
const compagnon = (): Ligne => ({ id: "p-comp", entity_id: "compagnon", label: "Frère Aldric", is_ally: true, initiative: 15, display_order: 1, hp_current: 20, hp_max: 20, ac: 16, conditions: [], pos_x: null, pos_y: null });
const gobelin = (): Ligne => ({ id: "p-garde", entity_id: "garde", label: "le gobelin", is_ally: false, initiative: 10, display_order: 2, hp_current: 30, hp_max: 30, ac: 12, conditions: [], pos_x: null, pos_y: null });
const jouer = () => jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });

const fiche = (abilities: Record<string, number>) => ({
  __v: 1 as const, size: "Medium", creature_type: "Humanoid", ac: { value: 16 }, hp: { value: 20 }, speed: "9 m",
  abilities: abilities as ProfilDeCompagnon["statblock"]["abilities"], saving_throws: {}, skills: { medicine: 3 }, challenge_rating: "5",
  traits: [], actions: [], reactions: [], legendary_actions: [],
});
const masse = { name: "Masse d'armes", melee: true, ranged: false, attackBonus: 5, damage: [{ count: 1, faces: 6, bonus: 2, type: "bludgeoning" }] };
const clerc = (): ProfilDeCompagnon => ({
  statblock: fiche({ str: 14, dex: 10, con: 14, int: 10, wis: 16, cha: 10 }),
  attaques: [masse],
  multiattaque: null,
  incantation: { caracteristique: "wis", dd: 13, bonusAttaque: 5, sansMateriel: true, sorts: [{ key: "cure-wounds", nom: "Soins", usages: 2, niveauLance: 1, cleUsage: "emplacement:1" }] },
  vitesse: 9,
  medecine: 3,
  soins: [],
  offensives: [],
  relances: [],
});
const epee = { name: "Épée longue", melee: true, ranged: false, attackBonus: 6, damage: [{ count: 1, faces: 8, bonus: 3, type: "slashing" }] };
const guerrier = (): ProfilDeCompagnon => ({
  statblock: fiche({ str: 16, dex: 12, con: 14, int: 10, wis: 10, cha: 10 }),
  attaques: [epee],
  multiattaque: { options: [{ steps: [{ attacks: ["Épée longue"], count: 2 }] }] },
  incantation: null,
  vitesse: 9,
  medecine: 0,
  soins: [{ ruleKey: "fighter-second-wind", activationId: "second-wind", variantId: null, label: "Second souffle", cout: "bonus", surSoi: true, ressources: ["second-wind"] }],
  offensives: [],
  relances: [],
});
const renvoi = { ruleKey: "cleric-channel-divinity", activationId: "turn-undead", variantId: null, label: "Renvoi des morts-vivants", zone: true, aire: { shape: "emanation" as const, size: 9, origin: "self" as const }, typesDeCreature: ["undead"], portee: null, typeDeDegats: null, ressources: ["channel-divinity"] };
const etincelle = (type: string) => ({ ruleKey: "cleric-channel-divinity", activationId: "divine-spark", variantId: type, label: `Étincelle divine (${type})`, zone: false, aire: null, typesDeCreature: null, portee: 9, typeDeDegats: type, ressources: ["channel-divinity"] });
const etincelleQuiSoigne = { ruleKey: "cleric-channel-divinity", activationId: "divine-spark", variantId: "heal", label: "Étincelle divine (soin)", cout: "action" as const, surSoi: false, ressources: ["channel-divinity"] };
const souffle = { ruleKey: "dragonborn-breath", activationId: "breath", variantId: null, label: "Souffle", zone: true, aire: { shape: "cone" as const, size: 4.5, origin: "self" as const }, typesDeCreature: null, portee: null, typeDeDegats: "fire", ressources: ["breath-weapon"] };

beforeEach(() => {
  zone = "engaged";
  but = "vaincre";
  traits = [];
  actions = [];
  skills = {};
  typeDuGarde = "Humanoid";
  defenses = undefined;
  effetsEnBase = [];
  effetsAppliques = [];
  profil = null;
  restantes = { "channel-divinity": 2 };
  etatsEcrits.length = 0;
  activations.length = 0;
});


describe("banc", () => {
  it("temps par tour", async () => {
    actions = [{ name: "Épée", text: "Melee Attack Roll: +4, reach 5 ft. Hit: 5 (1d6 + 2) Slashing damage." }];
    const camp = (allies: number, ennemis: number) => [pj(200), ...Array.from({ length: allies }, (_, i) => ({ ...compagnon(), id: `p-a${i}`, entity_id: `a${i}`, label: `Allié ${i}`, hp_current: 500, hp_max: 500 })), ...Array.from({ length: ennemis }, (_, i) => ({ ...gobelin(), id: `p-g${i}`, entity_id: i === 0 ? "garde" : `g${i}`, label: `gobelin ${i}`, hp_current: 500, hp_max: 500 }))];
    for (const tour of [0, 1]) for (const [a, e] of [[0, 1], [1, 1], [0, 4], [3, 4]] as const) {
      const t: number[] = [];
      let faits: string[] = [];
      for (let k = 0; k < 200; k++) { lignes = camp(a, e); compteur.n = 0; const d = performance.now(); faits = await jouer(); t.push(performance.now() - d); }
      t.sort((x, y) => x - y);
      if (tour) console.log(`BANC allies=${a} ennemis=${e} mediane=${t[100]!.toFixed(2)}ms p95=${t[190]!.toFixed(2)}ms base=${compteur.n} faits=${faits.length} ${a === 3 ? faits.slice(0, 2).join(" | ") : ""}`);
    }
  }, 60000);
});
