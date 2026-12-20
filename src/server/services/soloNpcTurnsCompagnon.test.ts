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
  putSceneState: async () => undefined,
}));
vi.mock("@/src/server/services/soloRollWindow", () => ({
  fenetreSurAttaqueDePnj: async () => ({ kind: "continue", touche: true }),
  fenetreSurDegatsDePnj: async (_s: unknown, p: { degats: number }) => ({ kind: "continue", degats: p.degats, names: null }),
  fenetreSurTestDePnj: async (_s: unknown, p: { total: number; dc: number }) => ({ kind: "continue", reussi: p.total >= p.dc, names: null }),
  fenetreSurSauvegardeDuPj: async (_s: unknown, p: { total: number; dc: number }) => ({ kind: "continue", reussi: p.total >= p.dc, names: null }),
}));
vi.mock("@/src/server/repos/combats", () => ({
  getCombatById: async () => ({ id: "c1", status: "running", round: 1 }),
  listCombatParticipants: async () => lignes,
  updateCombat: async () => undefined,
  updateCombatParticipant: async () => ({}),
}));
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypeForEntities: async (_s: unknown, ids: string[]) =>
    ids.filter((id) => id === "garde").map((id) => ({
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
    effetsAppliques = p.effects;
    return { changes: [] };
  },
}));
/** La fiche du personnage : Force +0, maîtrise +2 (DD de lutte 10), sauvegardes à +0. */
vi.mock("@/src/server/services/characterActions", () => ({
  resolveCharacterActionContext: async () => ({
    sheet: {
      proficiencyBonus: 2,
      abilities: Object.fromEntries(["str", "dex", "con", "int", "wis", "cha"].map((c) => [c, { mod: 0 }])),
      savingThrows: Object.fromEntries(["str", "dex", "con", "int", "wis", "cha"].map((c) => [c, { mod: 0 }])),
      passives: { perception: { value: 10 } },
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

describe("V4-177 — un compagnon à fiche de personnage joue son tour en solo", () => {
  it("un clerc soigne le personnage en péril par Soins, avec son modificateur de Sagesse", async () => {
    profil = clerc();
    lignes = [pj(6), compagnon(), gobelin()];
    const faits = (await jouer()).join(" ");
    expect(faits).toContain("Frère Aldric lance Soins sur Ysolde");
    // 2d8 à 10 chacun… le dé fait toujours 10, borné à 8 : 8 + 8 + 3.
    expect(effetsAppliques.some((e) => e.action === "heal" && e.who === "participant:p-pj")).toBe(true);
  });

  it("sans allié en péril, le clerc frappe le gobelin", async () => {
    profil = clerc();
    lignes = [pj(20), compagnon(), gobelin()];
    const faits = (await jouer()).join(" ");
    expect(faits).not.toContain("lance Soins");
    expect(faits).toContain("Masse d'armes");
  });

  it("un guerrier frappe deux fois avec Attaque supplémentaire", async () => {
    profil = guerrier();
    lignes = [pj(20), compagnon(), gobelin()];
    const faits = (await jouer()).join(" ");
    expect(faits.match(/Épée longue/g)?.length ?? 0).toBeGreaterThanOrEqual(2);
  });

  it("l'emplacement dépensé est recopié dans l'état de jeu de sa fiche", async () => {
    profil = clerc();
    lignes = [pj(6), compagnon(), gobelin()];
    await jouer();
    expect(etatsEcrits).toContainEqual({ entityId: "compagnon", patch: { spell_slots_used: { "1": 1 } } });
  });

  it("un guerrier en péril prend son Second souffle en action bonus, puis frappe", async () => {
    profil = guerrier();
    lignes = [pj(20), { ...compagnon(), hp_current: 6 }, gobelin()];
    const faits = (await jouer()).join(" ");
    expect(activations).toEqual([expect.objectContaining({ ruleKey: "fighter-second-wind", targetParticipantIds: [] })]);
    expect(faits).toContain("Frère Aldric : Second souffle (action bonus). Frère Aldric récupère 9 PV.");
    expect(faits).toContain("Épée longue");
  });

  it("sans péril, pas de Second souffle", async () => {
    profil = guerrier();
    lignes = [pj(20), compagnon(), gobelin()];
    await jouer();
    expect(activations).toEqual([]);
  });

  it("Fougue : son attaque faite, le guerrier reprend une action et frappe encore", async () => {
    profil = { ...guerrier(), relances: [{ ruleKey: "fighter-action-surge", activationId: "action-surge", label: "Fougue" }] };
    lignes = [pj(20), compagnon(), { ...gobelin(), hp_current: 200, hp_max: 200 }];
    const faits = (await jouer()).join(" ");
    expect(activations).toEqual([expect.objectContaining({ ruleKey: "fighter-action-surge", activationId: "action-surge" })]);
    expect(faits).toContain("Frère Aldric : Fougue, une action de plus.");
    expect(faits.match(/avec Épée longue/g)?.length).toBe(4);
  });

  it("Renvoi des morts-vivants contre un mort-vivant, au lieu de frapper", async () => {
    profil = { ...clerc(), offensives: [renvoi] };
    typeDuGarde = "Undead";
    lignes = [pj(20), compagnon(), gobelin()];
    const faits = (await jouer()).join(" ");
    expect(activations).toEqual([expect.objectContaining({ activationId: "turn-undead", targetParticipantIds: ["p-garde"] })]);
    expect(faits).toContain("Frère Aldric : Renvoi des morts-vivants, sur le gobelin. le gobelin rate sa sauvegarde : renvoyé.");
    expect(faits).not.toContain("Masse d'armes");
  });

  it("pas de Renvoi sans mort-vivant en face : il frappe", async () => {
    profil = { ...clerc(), offensives: [renvoi] };
    lignes = [pj(20), compagnon(), gobelin()];
    const faits = (await jouer()).join(" ");
    expect(activations).toEqual([]);
    expect(faits).toContain("Masse d'armes");
  });

  it("Étincelle divine : la variante de dégâts que la cible ne réduit pas", async () => {
    profil = { ...clerc(), offensives: [etincelle("necrotic"), etincelle("radiant")] };
    defenses = { damage_resistances: ["Necrotic"] };
    lignes = [pj(20), compagnon(), gobelin()];
    const faits = (await jouer()).join(" ");
    expect(activations).toEqual([expect.objectContaining({ activationId: "divine-spark", variantId: "radiant", targetParticipantIds: ["p-garde"] })]);
    expect(faits).toContain("le gobelin subit 12 dégâts.");
  });

  it("garde sa dernière Étincelle pour soigner : il frappe au lieu de blesser", async () => {
    profil = { ...clerc(), soins: [etincelleQuiSoigne], offensives: [etincelle("radiant")] };
    restantes = { "channel-divinity": 1 };
    lignes = [pj(20), compagnon(), gobelin()];
    const faits = (await jouer()).join(" ");
    expect(activations).toEqual([]);
    expect(faits).toContain("Masse d'armes");
  });

  it("deux Conduits divins : l'Étincelle blesse, et la dernière reste pour soigner", async () => {
    profil = { ...clerc(), soins: [etincelleQuiSoigne], offensives: [etincelle("radiant")] };
    lignes = [pj(20), compagnon(), gobelin()];
    await jouer();
    expect(activations).toEqual([expect.objectContaining({ activationId: "divine-spark", variantId: "radiant" })]);
  });

  it("deux alliés à ses côtés : deux Conduits divins gardés pour soigner, il frappe", async () => {
    profil = { ...clerc(), soins: [etincelleQuiSoigne], offensives: [etincelle("radiant")] };
    const garde = { ...compagnon(), id: "p-ami", entity_id: "ami", label: "Bran", initiative: 1, display_order: 3 };
    lignes = [pj(20), compagnon(), gobelin(), garde];
    const faits = (await jouer()).join(" ");
    expect(activations.filter((a) => a.activationId === "divine-spark")).toEqual([]);
    expect(faits).toContain("Masse d'armes");
  });

  it("un souffle sans filtre se pose vers l'ennemi au contact, sans prendre d'allié", async () => {
    profil = { ...clerc(), offensives: [souffle] };
    lignes = [pj(20), compagnon(), gobelin()];
    const faits = (await jouer()).join(" ");
    expect(activations).toEqual([expect.objectContaining({ ruleKey: "dragonborn-breath", targetParticipantIds: ["p-garde"] })]);
    expect(faits).toContain("Frère Aldric : Souffle, sur le gobelin.");
  });

  it("un souffle qui part de lui n'atteint pas un ennemi loin : il ne le lance pas", async () => {
    profil = { ...clerc(), offensives: [souffle], attaques: [{ ...masse, ranged: true }] };
    zone = "far";
    lignes = [pj(20), compagnon(), gobelin()];
    await jouer();
    expect(activations.filter((a) => a.ruleKey === "dragonborn-breath")).toEqual([]);
  });

  it("Fougue après un sort : l'action rendue relance un sort s'il en reste, sinon il frappe", async () => {
    const lanceur = (usages: number): ProfilDeCompagnon => ({
      ...guerrier(),
      relances: [{ ruleKey: "fighter-action-surge", activationId: "action-surge", label: "Fougue" }],
      incantation: { caracteristique: "int", dd: 13, bonusAttaque: 5, sansMateriel: true, sorts: [{ key: "fireball", nom: "Boule de feu", usages, niveauLance: 3, cleUsage: "emplacement:3" }] },
    });
    profil = lanceur(2);
    lignes = [pj(20), compagnon(), { ...gobelin(), hp_current: 300, hp_max: 300 }];
    let faits = (await jouer()).join(" ");
    expect(faits).toContain("Frère Aldric : Fougue, une action de plus.");
    // Le sort n'est pas encore reconnu par le personnage : « un sort ».
    expect(faits.match(/lance un sort sur le gobelin/g)?.length).toBe(2);
    expect(faits).not.toContain("avec Épée longue");

    activations.length = 0;
    profil = lanceur(1);
    lignes = [pj(20), compagnon(), { ...gobelin(), hp_current: 300, hp_max: 300 }];
    faits = (await jouer()).join(" ");
    expect(faits.match(/lance un sort sur le gobelin/g)?.length).toBe(1);
    expect(faits.match(/avec Épée longue/g)?.length).toBe(2);
  });

  it("les dés de bonus de sa fiche se lancent avec son attaque (Bénédiction)", async () => {
    profil = { ...clerc(), attaques: [{ ...masse, attackDice: [{ count: 1, faces: 4, label: "Bénédiction" }] }] };
    lignes = [pj(20), compagnon(), gobelin()];
    const faits = (await jouer()).join(" ");
    expect(faits).toContain("Bénédiction : +1d4");
  });

  it("sans profil lisible, il ne fait rien", async () => {
    lignes = [pj(20), compagnon(), gobelin()];
    const faits = (await jouer()).join(" ");
    expect(faits).not.toContain("Frère Aldric");
  });
});

// V4-198 : le repos long des PNJ lit leur agenda complet.
vi.mock("@/src/server/repos/lifeAgenda", () => ({ listActiveAgenda: async () => [] }));

describe("V4-195 — Sanctuaire posé par le personnage sur son compagnon", () => {
  const sanctuaire = (dc: number) => ({
    id: "fx-sanct",
    entity_id: null,
    combat_participant_id: "p-comp",
    source_key: "sanctuary",
    label: "Sanctuaire",
    modifiers: [],
    duration: { remainingRounds: 10, untilTurnEnd: null, untilRest: false },
    payload: { effectId: "sanctuary", activationId: "cast", source: "pj", conditions: [], endsOn: [], concentration: false, tokenGrants: null, tokenUsesLeft: 0, startedRound: 1, garde: { ability: "wis", dc } },
  });

  it("le gobelin qui rate sa sauvegarde ne vise pas le compagnon et frappe le personnage", async () => {
    lignes = [pj(), compagnon(), gobelin(), { ...gobelin(), id: "p-garde2", entity_id: "garde2", label: "le second gobelin", initiative: 5 }];
    effetsEnBase = [sanctuaire(13)];
    const faits = (await jouer()).join(" ");
    expect(faits).toContain("le gobelin ne peut se résoudre à viser Frère Aldric (Sanctuaire : sauvegarde de Sagesse ratée)");
    expect(faits).not.toMatch(/le gobelin [^.]*Frère Aldric[^.]*touche/);
  });

  it("une sauvegarde réussie passe outre", async () => {
    lignes = [pj(), compagnon(), gobelin(), { ...gobelin(), id: "p-garde2", entity_id: "garde2", label: "le second gobelin", initiative: 5 }];
    effetsEnBase = [sanctuaire(5)];
    const faits = (await jouer()).join(" ");
    expect(faits).toContain("le gobelin passe outre Sanctuaire sur Frère Aldric (sauvegarde de Sagesse réussie)");
  });
});
