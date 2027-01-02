import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { CharacterActionContext, CiblesDuJeu } from "@/src/server/services/characterActions";
import type { IntentTargetDetail, SpellOption } from "@/lib/solo/types";

/**
 * V3.2-96 — La base et la fiche jouable sont simulées : on vérifie l'ORDRE
 * (un refus avant tout dé ne dépense rien) et ce que le tour rend à la
 * boucle (faits, dégâts, soins, effet laissé au récit).
 */

const appels: string[] = [];
let attaque = { total: 17, isCritical: false, isCriticalFail: false };
/** V5-51 : l'objet qui accorde le sort ne répond pas. */
let objetMuet = false;
let degats: { total: number } | undefined = { total: 7 };
let concentration: { current: { spell_key: string; label: string }; broken: { spell_key: string; label: string } | null } | undefined;
let naturelPnj = 5;
/** Les naturels des PNJ, dans l'ordre des jets ; vide : `naturelPnj`. */
let naturels: number[] = [];
let combatEnCours: { id: string; status: string; round: number } | null = null;
/** Les lignes du combat ; V4-151 : leurs PV et leur place sur le plan. */
const LIGNES_DE_BASE = [
  { id: "g1", entity_id: "gob-1", ac: 13, hp_current: 7, hp_max: 7, temp_hp: 0, pos_x: null as number | null, pos_y: null as number | null },
  { id: "g2", entity_id: "gob-2", ac: 13, hp_current: 7, hp_max: 7, temp_hp: 0, pos_x: null as number | null, pos_y: null as number | null },
];
let lignesDuCombat = LIGNES_DE_BASE.map((l) => ({ ...l }));
/** V4-151 : les fiches v2 des mots de pouvoir, telles que l'import les écrit. */
const CHARGES_V2 = new Map<string, unknown>(
  Object.entries(JSON.parse((await import("node:fs")).readFileSync("data/srd/spell-effects-2024.json", "utf-8")) as Record<string, { payload?: unknown }>).flatMap(([k, v]) => (v.payload ? [[k, v.payload] as [string, unknown]] : []))
);
/** V3.2-127 : l'abri que le plan donne à chaque cible ; absent, aucun plan. */
let abri: { level: string; bonus: number | null } | null = null;
/** V4-109 : ce que les PNJ du combat font du sort (Contresort). */
let contre: { annule: boolean; faits: string[] } = { annule: false, faits: [] };
/** V4-129 : `castSpell` rend le lancer gratuit d'un sort accordé. */
let gratuitAccorde = false;
/** V4-134 : les options de Métamagie passées à `castSpell`, lancer par lancer. */
const metamagiesDemandees: string[][] = [];
const effetsPoses: { bearer: unknown; duration: unknown; payload: { concentration: boolean; source: string; conditions: string[] } }[] = [];

// V4-124 : les états du ruleset, sans base : ceux du SRD.
vi.mock("@/src/server/services/definitionsDEtats", async () => {
  const { SRD_CONDITION_EFFECTS } = await import("@/src/core/rules/etats");
  return { definitionsDEtatsDeLaCampagne: async () => SRD_CONDITION_EFFECTS, definitionsDEtatsDuRuleset: async () => SRD_CONDITION_EFFECTS };
});
vi.mock("server-only", () => ({}));
/** V5-41 : ce que « avant de payer » répond des sorts du temps, de la matière et des villes. */
const poignees = { avant: {} as Record<string, unknown> };
vi.mock("@/src/server/services/poigneesEnSolo", async (orig) => ({ ...(await orig<typeof import("./poigneesEnSolo")>()), avantLesPoignees: async () => poignees.avant }));
vi.mock("@/src/server/repos/runtimeState", () => ({ getRuntimeState: async () => ({ state: { spell_slots_used: {} } }) }));
/** V3.2-222 : le réglage « Composantes coûteuses » de la partie, et l'inventaire réécrit quand une composante est consumée. */
let composantesCouteuses = false;
const inventairesEcrits: { items: { id: string; qty: number }[] }[] = [];
vi.mock("@/src/server/services/tableSettings", () => ({ readTableSettings: async () => ({ solo_costly_components: composantesCouteuses }) }));
vi.mock("@/src/server/repos/blocks", () => ({
  updateBlockWithVersionCheck: async (_s: unknown, p: { data: { items: { id: string; qty: number }[] } }) => {
    inventairesEcrits.push(p.data);
    return {};
  },
  listBlocksByTypeForEntities: async () => [{ data: { __v: 1, size: "M", creature_type: "humanoid", ac: { value: 12 }, hp: { value: 9 }, speed: "9 m", abilities: { str: 10, dex: 14, con: 10, int: 10, wis: 10, cha: 10 } } }],
}));
vi.mock("@/src/server/repos/combats", () => ({
  listCombatsForCampaign: async () => (combatEnCours ? [combatEnCours] : []),
  listCombatParticipants: async () => lignesDuCombat,
  // V4-151 : la Réaction dépensée pour se relever (Mot de pouvoir guérisseur).
  updateCombatParticipant: async (_s: unknown, id: string, patch: { turnUsage?: unknown }) => {
    comptesEcrits.push({ id, ...patch });
    return {};
  },
}));
const comptesEcrits: { id: string; turnUsage?: unknown }[] = [];
vi.mock("@/src/server/repos/activeEffects", () => ({
  listFeatureEffectsForBearers: async () => [],
  insertFeatureEffect: async (_s: unknown, e: { bearer: unknown; duration: unknown; payload: { concentration: boolean; source: string; conditions: string[] } }) => {
    effetsPoses.push(e);
    return {};
  },
}));
vi.mock("@/src/server/repos/campaigns", () => ({ listCampaignCharacters: async () => [] }));
/** V3.2-213 : le premier effet de chaque sort, tel que sa fiche résolue le porte. */
const premiersEffets = new Map<string, Record<string, unknown>>();
/** V3.2-213 : les traces de dégâts successives (jet du sort, puis de chaque rebond). */
let tracesDegats: { text: string; value: number }[][] = [];
const typesDegats: (string | undefined)[] = [];
vi.mock("@/src/server/services/rules", () => ({
  resolveEntryBlocksInRulesetBatch: async () => new Map(),
  // V4-55 : la résolution rend la charge d'effets v2 ; le test l'écrit en v1 et la relit comme la résolution le fait.
  resolveEntryBlocksInRuleset: async (_s: unknown, _r: string, key: string) => {
    const { effectsV1ToV2 } = await import("@/src/core/rules/spellForm");
    if (key === "burning-hands" && enPoints) return { blocksByType: new Map([["spell_casting", { level: 1, school: "Evocation", classes: [], casting_time: { unit: "action", amount: 1 }, range: { kind: "self" }, duration: { unit: "instantaneous" }, concentration: false, components: ["V"], ritual: false }]]) };
    if (CHARGES_V2.has(key)) return { blocksByType: new Map([["effects", CHARGES_V2.get(key)]]) };
    return premiersEffets.has(key) ? { blocksByType: new Map([["effects", effectsV1ToV2({ effects: [{ id: "e1", ...premiersEffets.get(key) }] })]]) } : null;
  },
}));
/** V5-32 : ce que la réserve répond au paiement ; `null`, la magie des règles. */
let enPoints: { refus: "no_magic_points" | "beyond_mastery" } | { part: boolean } | null = null;
vi.mock("@/src/server/services/magieDuMonde", () => ({
  prixPour: () => (enPoints ? { cout: 2, points: 2, effort: { geste: "libre" }, skills: [] } : null),
  refusDePayer: async () => (enPoints && "refus" in enPoints ? enPoints.refus : null),
  payerEnPoints: async () => (appels.push("payerEnPoints"), { part: true, faits: ["Deux points de magie."], ...enPoints }),
  ressourceDeMagie: () => null,
}));
vi.mock("@/src/server/services/spellDetection", () => ({
  aurasMagiquesAPortee: async () => [{ bearer: "Le marchand", kind: "item" }],
}));
vi.mock("@/src/server/services/referenceChips", () => ({ resolveRuleNames: async () => new Map() }));
vi.mock("@/src/server/services/participantSave", () => ({ targetSaveBonus: async () => ({ bonus: 0, hint: null, dice: [], situation: { avantage: "normal", bonus: 0, raisons: [] } }) }));
vi.mock("@/src/server/services/soloCombatOpening", () => ({
  ouvrirCombatSolo: async () => {
    appels.push("ouvrirCombatSolo");
    return { combatId: "combat-1", cibleAc: 13, fait: "Le combat s'ouvre." };
  },
}));
// V4-109 : aucun PNJ ne contre dans ces tests (le Contresort des PNJ a les siens).
vi.mock("@/src/server/services/contresortPnj", () => ({ contresortDesPnj: async () => contre }));
/** V4-120 : ce que la zone couvre sur le plan (identifiants) ; `null` : aucun plan, la phrase décide. */
let zoneSurLePlan: string[] | null = null;
vi.mock("@/src/server/services/scenePlan", () => ({ abriDeLaCible: async () => abri, ciblesDeZoneDuPj: async () => zoneSurLePlan, murQuiArreteLeSortSolo: async () => null }));
// V4-181 : un sort lancé sur un mur se teste contre la base (mursEtSilence) ; ici, jamais de mur visé.
vi.mock("@/src/server/services/pansDeMur", () => ({ sortSurUnMurEnSolo: async () => null }));
// V4-113 : la poussée et la téléportation d'un sort, simulées ; leur calcul a ses tests dans le noyau.
let poussees: { cibleId: string; metres: number; sens: string }[] = [];
let teleports: { porteeM: number; decrit: boolean; compagnonsMax: number }[] = [];
let poussePush: { metres: number; direction: "away" | "toward" } | undefined;
/** V4-180 : la sauvegarde du sort a l'Avantage si le camp du lanceur combat la cible (Domination). */
let avantageSiCombattue = false;
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => null }));
/** V4-184 : le Sanctuaire d'un PNJ sur la cible (sa sauvegarde a ses tests avec l'attaque d'arme). */
let sanctuaireLu: { fait: string; perdue: boolean } | null = null;
/** V4-184 : Détourner l'attaque du chef gobelin (son jeu a ses tests avec l'attaque d'arme). */
let detourLu: { fait: string; cible: { id: string; label: string; ac: number; hp_current: number } } | null = null;
vi.mock("@/src/server/services/opportunite", async (orig) => ({
  ...(await orig<typeof import("@/src/server/services/opportunite")>()),
  sanctuaireContreLePj: async () => sanctuaireLu,
  detournerLAttaque: async () => detourLu,
}));
/** V4-195 (Murmures dissonants) : la Réaction de la cible est-elle encore libre ? */
let reactionLibre = true;
const reactionsDepensees: string[] = [];
vi.mock("@/src/server/services/turnBudgetWrite", async (orig) => ({
  ...(await orig<typeof import("@/src/server/services/turnBudgetWrite")>()),
  depenserReactionPour: async (_s: unknown, p: { participantId: string }) => {
    if (!reactionLibre) return false;
    reactionsDepensees.push(p.participantId);
    return true;
  },
}));
vi.mock("@/src/server/services/deplacementForceSolo", () => ({
  pousserUnPresent: async (_s: unknown, p: { cibleId: string; cibleNom: string; metres: number; sens: string }) => {
    poussees.push({ cibleId: p.cibleId, metres: p.metres, sens: p.sens });
    return { fait: `${p.cibleNom} recule de 3 m.`, zone: { entityId: "g1", zone: "near" } };
  },
}));
vi.mock("@/src/server/services/teleportationSolo", () => ({
  teleportationParSortSolo: async (_s: unknown, p: { porteeM: number; decrit: boolean; compagnonsMax: number }) => {
    teleports.push({ porteeM: p.porteeM, decrit: p.decrit, compagnonsMax: p.compagnonsMax });
    return { facts: ["Ysolde se téléporte loin de ses adversaires."], zones: { g1: "far" } };
  },
}));
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: () => (naturels.shift() ?? naturelPnj) - 1 } }));
vi.mock("@/src/server/services/characterActions", () => ({
  avecLesNombresDuSort: (c: CharacterActionContext) => ({ ...c, sheet: { ...c.sheet, spellcasting: { ability: "wis", saveDc: 17, attackBonus: 9, slots: {} } } }),
  rollSpellAttack: async () => {
    appels.push("rollSpellAttack");
    return { attack: { ...attaque, expression: "1d20 + {mod}", trace: [{ text: "d20", value: attaque.total - 5 }] }, recorded: true };
  },
  castSpell: async (
    _s: unknown,
    p: {
      spellKey: string;
      slotLevel: number;
      rollDamage?: boolean;
      free?: boolean;
      damageType?: string;
      overchannel?: boolean;
      freeCastMode?: string;
      metamagie?: { ids: string[] };
      jeu?: { casterId: string; saveDc?: number; cibles: CiblesDuJeu | ((ids: readonly string[]) => CiblesDuJeu) };
    }
  ) => {
    if (objetMuet) return { error: "item_not_mastered" };
    if (p.metamagie) metamagiesDemandees.push(p.metamagie.ids);
    // V4-120 : les cibles passent par le VRAI exécuteur, sur la charge que `readSpellMechanics` décrit
    // (Dextérité pour moitié, À terre, sauvegarde répétée) ; le dé de dégâts du mock sert pour toutes.
    let jeu: { effects: unknown[]; applied: unknown[] } | undefined;
    if (p.jeu) {
      const { effectsV1ToV2 } = await import("@/src/core/rules/spellForm");
      const { runEffectList } = await import("@/src/core/rules/effectList");
      const { avecLeLanceur } = await vi.importActual<typeof import("@/src/server/services/characterActions")>("@/src/server/services/characterActions");
      const cibles = typeof p.jeu.cibles === "function" ? p.jeu.cibles(p.metamagie?.ids ?? []) : p.jeu.cibles;
      // Une attaque de sort (le jeu ne lui passe sa cible que sur une touche) : 1d10 de feu à la touche, rien d'autre.
      const touche = ["fire-bolt", "chromatic-orb", "rayon-test"].includes(p.spellKey);
      const charge = CHARGES_V2.has(p.spellKey)
        ? (CHARGES_V2.get(p.spellKey) as import("@/src/core/schemas/rule-blocks/spellBlocks").EffectsBlockData)
        : p.spellKey === "rayon-test"
          ? {
              targets: { kind: "creature" as const },
              effects: [{ action: "attack" as const, who: "target", reach: "ranged" as const, source: "spell" as const, bonus: { op: "ref" as const, name: "spell_attack_bonus" }, on_hit: [{ action: "deal_damage" as const, who: "target", amount: { op: "dice" as const, count: 2, faces: 8 }, damage_type: "poison" }, { action: "apply_condition" as const, who: "target", key: "poisoned" }] }],
              durable_effects: [],
              variants: null,
            }
          : touche
        ? effectsV1ToV2({ effects: [{ id: "e1", formula: { op: "dice", count: 1, faces: 10 }, damage_type: "fire", attack: { range: "ranged" } }] })
        : effectsV1ToV2({ effects: [{ id: "e1", ...(degats ? { formula: { op: "dice", count: 1, faces: 10 }, damage_type: "fire" } : {}), save: { ability: "dex", effect_on_success: "half" }, target: { immune_conditions_block: ["prone"] }, repeat_save: "turn_end" }] });
      const joue = runEffectList({
        effects: charge.effects,
        durableEffects: charge.durable_effects,
        actorId: p.jeu.casterId,
        targetIds: cibles.map((c) => c.id),
        ctx: { actors: avecLeLanceur(cibles, p.jeu.casterId, { spell_save_dc: p.jeu.saveDc ?? 13 }) },
        originId: "test",
        currentTurn: null,
        round: null,
        rng: { nextInt: () => (naturels.shift() ?? naturelPnj) - 1 },
        sharedDice: () => degats?.total ?? 0,
        ...(touche ? { attackVerdict: { hit: true, critical: false } } : {}),
      });
      if (joue.ok) jeu = { effects: joue.effects, applied: joue.applied };
    }
    appels.push(`castSpell:${p.slotLevel}:${p.rollDamage === false ? "sans-degats" : "degats"}${p.free ? ":gratuit" : ""}${p.overchannel ? ":surcharge" : ""}${p.freeCastMode ? `:${p.freeCastMode}` : ""}`);
    typesDegats.push(p.damageType);
    return {
      slotLevelConsumed: p.slotLevel,
      remainingSlots: 1,
      damage: p.rollDamage === false || !degats ? undefined : { ...degats, expression: "1d10", trace: tracesDegats.shift() ?? [] },
      concentration,
      // V4-129 : le mock rend la Surcharge demandée avec un contrecoup de 13, et le lancer gratuit d'un sort accordé.
      ...(p.overchannel ? { overchannel: { backlash: { total: 13, trace: [] } } } : {}),
      ...(gratuitAccorde && p.freeCastMode !== "never" ? { freeCast: true } : {}),
      // V4-134 : le mock paie chaque option demandée un point.
      ...(p.metamagie ? { metamagie: { ids: p.metamagie.ids, points: p.metamagie.ids.length, gratuite: null } } : {}),
      ...(jeu ? { jeu } : {}),
    };
  },
  itemLabel: (item: { label?: string; ref?: { key: string } }) => item.label ?? item.ref?.key ?? "?",
  readSpellMechanics: async () => ({ save: { ability: "dex", effectOnSuccess: "half", ...(avantageSiCombattue ? { advantageIfFighting: true } : {}) }, hasFormula: true, target: { immune_conditions_block: ["prone"] }, repeatSave: true, ...(poussePush ? { push: poussePush } : {}) }),
}));

const { castSoloSpell } = await import("./soloSpells");
const supabase = {} as SupabaseClient<Database>;

const ctx = {
  entityId: "pj",
  entityName: "Ysolde",
  rulesetId: "rs",
  spellcastingData: { __v: 1, sources: [], known: ["rayon-test", "fire-bolt", "burning-hands", "cure-wounds", "light", "magic-missile", "hold-person", "alarm", "chromatic-orb", "false-life", "detect-magic", "elementalism", "misty-step", "dimension-door"].map((key) => ({ ref: { kind: "rule", key }, origin: "spellbook" })), prepared: [], slot_override: null },
  sheet: { grantedSpells: [], features: [], spellcasting: { ability: "int", saveDc: 13, attackBonus: 5, slots: { 1: 2 } }, healing: { maxDice: false }, savingThrows: { wis: { mod: 1 } } },
  activeEffects: [],
  weaponByKey: {},
  ruleNameByKey: {},
  costByKey: {},
} as unknown as CharacterActionContext;

const unEmplacement = [{ level: 1, remaining: 1, pool: "slots" as const }];
const SORTS: SpellOption[] = [
  { key: "rayon-test", label: "Rayon nauséeux", level: 1, genre: "attack", concentration: false, slots: unEmplacement, cost: "action", area: null, durationRounds: null },
  { key: "fire-bolt", label: "Trait de feu", level: 0, genre: "attack", concentration: false, slots: [], cost: "action", area: null, durationRounds: null },
  { key: "light", label: "Lumière", level: 0, genre: "narrative", concentration: false, slots: [], cost: "action", area: null, durationRounds: null },
  { key: "burning-hands", label: "Mains brûlantes", level: 1, genre: "save", concentration: false, slots: unEmplacement, cost: "action", area: { shape: "cone", size: 4.5, origin: "self" }, durationRounds: null },
  { key: "cure-wounds", label: "Soins", level: 1, genre: "heal", concentration: false, slots: unEmplacement, cost: "action", area: null, durationRounds: null },
  { key: "magic-missile", label: "Projectile magique", level: 1, genre: "damage", concentration: false, slots: [], cost: "action", area: null, durationRounds: null },
  { key: "hold-person", label: "Immobilisation de personne", level: 1, genre: "save", concentration: true, slots: unEmplacement, cost: "action", area: null, durationRounds: 10 },
  { key: "alarm", label: "Alarme", level: 1, genre: "narrative", concentration: false, slots: unEmplacement, cost: "long", area: null, durationRounds: null },
  { key: "chromatic-orb", label: "Orbe chromatique", level: 1, genre: "attack", concentration: false, slots: unEmplacement, cost: "action", area: null, durationRounds: null },
  { key: "false-life", label: "Simulacre de vie", level: 1, genre: "temp_hp", concentration: false, slots: unEmplacement, cost: "action", area: null, durationRounds: null },
  { key: "detect-magic", label: "Détection de la magie", level: 1, genre: "detect", concentration: true, slots: unEmplacement, cost: "action", area: null, durationRounds: 100, ritual: true, castingTime: { unit: "action", amount: 1 } },
  { key: "elementalism", label: "Élémentalisme", level: 0, genre: "described", concentration: false, slots: [], cost: "action", area: null, durationRounds: null },
  { key: "misty-step", label: "Foulée brumeuse", level: 2, genre: "teleport", concentration: false, slots: [{ level: 2, remaining: 1, pool: "slots" as const }], cost: "bonus", area: null, durationRounds: null },
  { key: "dimension-door", label: "Porte dimensionnelle", level: 4, genre: "teleport", concentration: false, slots: [{ level: 4, remaining: 1, pool: "slots" as const }], cost: "action", area: null, durationRounds: null },
  { key: "sleep", label: "Sommeil", level: 1, genre: "narrative", concentration: true, slots: unEmplacement, cost: "action", area: null, durationRounds: 10 },
];
const gobelin: IntentTargetDetail = { id: "participant:g1", label: "Gobelin", ac: 13, hpCurrent: 7, source: "combat" };
const gobelin2: IntentTargetDetail = { id: "participant:g2", label: "Gobelin 2", ac: 13, hpCurrent: 7, source: "combat" };
const mabelle: IntentTargetDetail = { id: "entity:mabelle", label: "Mabelle", ac: null, hpCurrent: null, source: "scene" };

function lancer(actionId: string, target: IntentTargetDetail | null, slotLevel = 1, targets?: IntentTargetDetail[], text?: string) {
  return castSoloSpell(supabase, { ctx, spells: SORTS, campaignId: "camp", callerId: "u", worldId: "w", locale: "fr", choice: { actionId, slotLevel, advantage: "normal" }, target, ...(targets ? { targets } : {}), ...(text ? { text } : {}) });
}

beforeEach(() => {
  objetMuet = false;
  lignesDuCombat = LIGNES_DE_BASE.map((l) => ({ ...l }));
  zoneSurLePlan = null;
  sanctuaireLu = null;
  detourLu = null;
  appels.length = 0;
  poussees = [];
  teleports = [];
  poussePush = undefined;
  avantageSiCombattue = false;
  attaque = { total: 17, isCritical: false, isCriticalFail: false };
  degats = { total: 7 };
  concentration = undefined;
  naturelPnj = 5;
  naturels = [];
  combatEnCours = null;
  effetsPoses.length = 0;
  abri = null;
  tracesDegats = [];
  typesDegats.length = 0;
  premiersEffets.clear();
  premiersEffets.set("chromatic-orb", { attack: { range: "ranged" }, damage_type_choice: ["acid", "fire", "lightning", "cold", "poison", "thunder"], leap: { on: "matching_dice", range_m: 9 } });
  composantesCouteuses = false;
  gratuitAccorde = false;
  metamagiesDemandees.length = 0;
  inventairesEcrits.length = 0;
  premiersEffets.set("elementalism", { described: { fr: "Appel d’air : une brise." } });
});

describe("la magie payée en points (V5-32)", () => {
  const sort = SORTS.find((s) => s.key === "burning-hands")!;
  const enPayant = (target: IntentTargetDetail | null = gobelin) => castSoloSpell(supabase, { ctx: { ...ctx, sheet: { ...ctx.sheet, spellcasting: undefined } } as CharacterActionContext, spells: [{ ...sort, slots: [], points: { cout: 2, reste: 9 } }], campaignId: "camp", callerId: "u", worldId: "w", locale: "fr", choice: { actionId: sort.key, slotLevel: 1, advantage: "normal" }, target });
  beforeEach(() => void (enPoints = { part: true }));
  afterEach(() => void (enPoints = null));
  it("part sans emplacement ni classe, une fois payé, au DD de ses compétences", async () => {
    const r = await enPayant();
    expect(appels.filter((a) => a !== "rollSpellAttack")).toEqual(["payerEnPoints", "castSpell:1:degats:gratuit"]);
    if ("error" in r) throw new Error(r.error);
    expect(r.facts[0]).toBe("Deux points de magie.");
    expect(r.facts.join(" ")).toContain("17");
  });
  it("V5-41 : un sort composé pose ce que l'effet change, pas seulement ses états", async () => {
    const { composer, zComposition } = await import("@/src/core/rules/composer");
    const { MAGIE_D_ESSAI } = await import("@/src/core/rules/magieEssai");
    const lent = composer(MAGIE_D_ESSAI, zComposition.parse({ intention: "i-hinder", elements: ["e-tout"], pouvoir: "slow", duree: "minute" }), "Lenteur");
    if (!lent.ok) throw new Error(lent.refus.raison);
    CHARGES_V2.set("burning-hands", lent.sort.effects);
    combatEnCours = { id: "combat-1", status: "running", round: 3 };
    naturelPnj = 2;
    try {
      const r = await enPayant();
      if ("error" in r) throw new Error(r.error);
      expect(effetsPoses[0]).toMatchObject({ bearer: { participantId: "g1" }, modifiers: [{ target: "speed_halved", op: "set", value: 1 }] });
    } finally {
      CHARGES_V2.delete("burning-hands");
    }
  });
  it("V5-41 : un round qu'on ne peut pas reprendre ne se paie pas ; une ville lointaine se frappe sans cible ni jet", async () => {
    try {
      poignees.avant = { refus: "nothing_to_rewind" };
      expect(await enPayant(null)).toEqual({ error: "nothing_to_rewind" });
      expect(appels).toEqual([]);
      poignees.avant = {};
      expect(await enPayant(null)).toEqual({ error: "spell_needs_target" });
      poignees.avant = { desastre: { siteId: "s1", ville: "Hornver", ici: false, rayon: 1500, type: "fire", tranches: 4 } };
      const r = await enPayant(null);
      if ("error" in r) throw new Error(r.error);
      expect(r.facts).toContain("Ysolde lance Mains brûlantes sur Hornver.");
      expect(r.detail.disaster).toMatchObject({ siteId: "s1" });
      expect(r.effects).toEqual([]);
    } finally {
      poignees.avant = {};
    }
  });
  it("hors d'atteinte, il est refusé avant tout paiement ; brisé en le forçant, il ne fait rien", async () => {
    enPoints = { refus: "beyond_mastery" };
    expect(await enPayant()).toEqual({ error: "beyond_mastery" });
    expect(appels).toEqual([]);
    enPoints = { part: false };
    expect(await enPayant()).toMatchObject({ effects: [], detail: { fizzled: true } });
    expect(appels).toEqual(["payerEnPoints"]);
  });
});

describe("un sort refusé ne coûte rien", () => {
  it("un sort que la fiche ne connaît pas", async () => {
    expect(await lancer("fireball", gobelin, 3)).toEqual({ error: "spell_not_known" });
    expect(appels).toEqual([]);
  });

  it("un sort sans emplacement libre : aucun dé, aucun emplacement", async () => {
    expect(await lancer("magic-missile", gobelin)).toEqual({ error: "no_slot_available" });
    expect(appels).toEqual([]);
  });

  it("un sort d'une minute pendant un combat (V3.2-97)", async () => {
    combatEnCours = { id: "combat-1", status: "running", round: 2 };
    expect(await lancer("alarm", null)).toEqual({ error: "spell_too_long_for_combat" });
    expect(appels).toEqual([]);
  });

  it("un sort qui vise quelqu'un, sans cible", async () => {
    expect(await lancer("fire-bolt", null, 0)).toEqual({ error: "spell_needs_target" });
    expect(appels).toEqual([]);
  });
});

describe("ce que le sort fait", () => {
  it("l'objet qui l'accorde ne répond pas : l'action est perdue, pas refusée (V5-51)", async () => {
    objetMuet = true;
    const bague = { key: "fire-bolt", label: "Bague des braises", epreuve: { competence: "Arcanes", dc: 12 } };
    const jouer = (grantedSpells: unknown[]) =>
      castSoloSpell(supabase, { ctx: { ...ctx, sheet: { ...ctx.sheet, grantedSpells } } as unknown as CharacterActionContext, spells: SORTS, campaignId: "camp", callerId: "u", worldId: "w", locale: "fr", choice: { actionId: "fire-bolt", slotLevel: 0, advantage: "normal" }, target: gobelin });
    expect(await jouer([bague])).toMatchObject({ facts: [expect.stringMatching(/^Bague des braises ne répond pas/)], detail: { fizzled: true }, effects: [] });
    expect(await jouer([])).toEqual({ error: "item_not_mastered" });
  });
  it("une attaque de sort qui touche : le jet, puis l'emplacement et les dégâts, pour la cible", async () => {
    const r = await lancer("fire-bolt", gobelin, 7);
    if ("error" in r) throw new Error(r.error);
    // Un sort mineur part au niveau 0, quoi que le client envoie.
    expect(appels).toEqual(["rollSpellAttack", "castSpell:0:degats"]);
    expect(r.detail.verdict).toBe("hit");
    expect(r.detail.damage).toMatchObject({ total: 7 });
    expect(r.facts[0]).toContain("contre CA 13 — touché");
  });

  it("V4-184 : retenu par le Sanctuaire de la cible, le sort est perdu : l'emplacement part, ni jet ni dégâts", async () => {
    combatEnCours = { id: "combat-1", status: "running", round: 2 };
    sanctuaireLu = { fait: "Le Sanctuaire du gobelin retient Ysolde : l'attaque est perdue.", perdue: true };
    const r = await lancer("fire-bolt", gobelin, 0);
    if ("error" in r) throw new Error(r.error);
    expect(appels).toEqual(["castSpell:0:sans-degats"]);
    expect(r.facts).toContain(sanctuaireLu.fait);
    expect(r.detail.sanctuary).toEqual({ target: "participant:g1", lost: true });
  });

  it("V4-184 : touché, le chef gobelin détourne le sort sur un allié ; le jet relu contre sa CA, les dégâts pour lui", async () => {
    combatEnCours = { id: "combat-1", status: "running", round: 2 };
    detourLu = { fait: "Le chef gobelin réagit (Redirect Attack) : Gobelin 2 prend sa place et devient la cible de l'attaque.", cible: { id: "g2", label: "Gobelin 2", ac: 15, hp_current: 7 } };
    const r = await lancer("fire-bolt", gobelin, 0);
    if ("error" in r) throw new Error(r.error);
    expect(r.facts).toContain(detourLu.fait);
    expect(r.detail.redirected_target).toEqual({ id: "participant:g2", label: "Gobelin 2" });
    expect(r.detail.ac).toBe(15);
    expect(r.detail.verdict).toBe("hit");
    expect(r.facts.join(" ")).toContain("Dégâts sur Gobelin 2 : 7.");
  });

  it("une attaque ratée dépense le sort sans lancer de dégâts", async () => {
    attaque = { total: 8, isCritical: false, isCriticalFail: false };
    const r = await lancer("fire-bolt", gobelin, 0);
    if ("error" in r) throw new Error(r.error);
    expect(appels).toEqual(["rollSpellAttack", "castSpell:0:sans-degats"]);
    expect(r.detail.damage).toBeUndefined();
  });

  it("une sauvegarde réussie par la cible : la moitié des dégâts, aucun état", async () => {
    naturelPnj = 15;
    const r = await lancer("burning-hands", gobelin);
    if ("error" in r) throw new Error(r.error);
    expect(r.detail.save).toEqual({ ability: "dex", dc: 13, passed: true });
    expect(r.detail.damage).toMatchObject({ total: 3 });
    expect(r.effects).toEqual([]);
    // Ni le dé ni le total de la cible : seulement le DD et l'issue (ADR 0118 §5).
    expect(r.facts.join(" ")).not.toContain("15");
  });

  it("une sauvegarde ratée : tous les dégâts, et l'état du sort", async () => {
    naturelPnj = 2;
    const r = await lancer("burning-hands", gobelin);
    if ("error" in r) throw new Error(r.error);
    expect(r.detail.damage).toMatchObject({ total: 7 });
    expect(r.effects).toEqual([{ action: "apply_condition", who: "participant:g1", key: "prone" }]);
  });

  it("un sort de dégâts sur un présent de la scène ouvre le combat d'abord (ADR 0121)", async () => {
    const r = await lancer("burning-hands", mabelle);
    if ("error" in r) throw new Error(r.error);
    expect(appels[0]).toBe("ouvrirCombatSolo");
    expect(r.detail.combat_opened_id).toBe("combat-1");
  });

  it("des soins sans cible se lancent sur soi", async () => {
    const r = await lancer("cure-wounds", null);
    if ("error" in r) throw new Error(r.error);
    expect(r.effects).toEqual([{ action: "heal", who: "pj", amount: 7 }]);
    expect(r.facts[0]).toContain("sur soi-même");
  });

  it("un effet que le moteur ne joue pas : le sort part, l'effet est laissé au récit et le fil le dit", async () => {
    const r = await lancer("light", null, 0);
    if ("error" in r) throw new Error(r.error);
    expect(appels).toEqual(["castSpell:0:sans-degats"]);
    expect(r.detail.narrative_effect).toBe(true);
    expect(r.facts.some((f) => f.includes("laissé au récit"))).toBe(true);
  });

  it("un sort de concentration le dit, et nomme celle qu'il rompt", async () => {
    concentration = { current: { spell_key: "cure-wounds", label: "Soins" }, broken: { spell_key: "bless", label: "Bénédiction" } };
    const r = await lancer("cure-wounds", null);
    if ("error" in r) throw new Error(r.error);
    expect(r.facts).toContain("La concentration de Ysolde sur Bénédiction est rompue.");
    expect(r.facts).toContain("Ysolde se concentre sur Soins.");
  });
});

describe("en combat (V3.2-97)", () => {
  it("Mains brûlantes sur deux gobelins : un dé de dégâts, une sauvegarde chacun, la moitié pour qui réussit", async () => {
    combatEnCours = { id: "combat-1", status: "running", round: 2 };
    naturels = [15, 2];
    const r = await lancer("burning-hands", gobelin, 1, [gobelin, gobelin2]);
    if ("error" in r) throw new Error(r.error);
    expect(appels).toEqual(["castSpell:1:degats"]);
    expect(r.effects).toEqual([
      { action: "deal_damage", who: "participant:g1", amount: 3 },
      { action: "deal_damage", who: "participant:g2", amount: 7 },
      { action: "apply_condition", who: "participant:g2", key: "prone" },
    ]);
    expect(r.detail.targets).toEqual([
      { id: "participant:g1", label: "Gobelin", passed: true, damage: 3 },
      { id: "participant:g2", label: "Gobelin 2", passed: false, damage: 7 },
    ]);
    // Les dégâts d'une zone partent par cible : rien dans `detail.damage`, que la boucle appliquerait à la seule première.
    expect(r.detail.damage).toBeUndefined();
    expect(r.facts).toContain("Gobelin : sauvegarde réussie, 3 dégâts.");
    expect(r.facts).toContain("Gobelin 2 : sauvegarde ratée, 7 dégâts.");
  });

  it("un sort à une cible ne touche que la première, même si la phrase en nomme deux", async () => {
    const r = await lancer("hold-person", gobelin, 1, [gobelin, gobelin2]);
    if ("error" in r) throw new Error(r.error);
    expect(r.effects.every((e) => "who" in e && e.who === "participant:g1")).toBe(true);
  });

  it("le coût du sort part avec le tour : la boucle dépense l'action, l'action bonus ou la réaction qu'il dit", async () => {
    const r = await lancer("fire-bolt", gobelin, 0);
    if ("error" in r) throw new Error(r.error);
    expect(r.detail.spell).toMatchObject({ cost: "action" });
  });

  it("un état imposé par un sort de concentration est tenu par elle : sa perte l'emporte", async () => {
    combatEnCours = { id: "combat-1", status: "running", round: 3 };
    naturelPnj = 2;
    const r = await lancer("hold-person", gobelin);
    if ("error" in r) throw new Error(r.error);
    expect(effetsPoses).toHaveLength(1);
    expect(effetsPoses[0]).toMatchObject({ bearer: { participantId: "g1" }, payload: { concentration: true, source: "pj", conditions: ["prone"] } });
    // V3.2-118 : la durée du sort (1 minute) et la sauvegarde refaite à chaque fin de tour, au DD du lanceur.
    expect(effetsPoses[0]).toMatchObject({ duration: { remainingRounds: 10 }, payload: { repeatSave: { ability: "dex", dc: 13 } } });
  });

  it("V4-180 : une sauvegarde « avec l'Avantage si on la combat » : deux d20, le meilleur gardé", async () => {
    combatEnCours = { id: "combat-1", status: "running", round: 3 };
    avantageSiCombattue = true;
    naturels.push(3, 18);
    await lancer("hold-person", gobelin);
    expect(effetsPoses).toEqual([]);
  });

  it("V4-180 : sans la mention, le premier d20 seul", async () => {
    combatEnCours = { id: "combat-1", status: "running", round: 3 };
    naturels.push(3, 18);
    await lancer("hold-person", gobelin);
    expect(effetsPoses).toHaveLength(1);
  });

  it("une cible qui réussit sa sauvegarde ne porte rien", async () => {
    combatEnCours = { id: "combat-1", status: "running", round: 3 };
    naturelPnj = 18;
    await lancer("hold-person", gobelin);
    expect(effetsPoses).toEqual([]);
  });
});

describe("l'abri du plan (V3.2-127)", () => {
  it("une attaque de sort contre une cible à demi abritée : +2 à sa CA, et le fil le dit", async () => {
    abri = { level: "half", bonus: 2 };
    attaque = { total: 14, isCritical: false, isCriticalFail: false };
    const r = await lancer("fire-bolt", gobelin, 0);
    if ("error" in r) throw new Error(r.error);
    expect(r.facts[0]).toContain("contre CA 15 (abri : +2) — raté");
  });

  it("une cible entièrement à l'abri : refusé avant tout dé", async () => {
    abri = { level: "total", bonus: null };
    expect(await lancer("fire-bolt", gobelin, 0)).toEqual({ error: "total_cover" });
    expect(appels).toEqual([]);
  });

  it("une sauvegarde de Dextérité derrière un abri : le bonus aide la cible", async () => {
    abri = { level: "three_quarters", bonus: 5 };
    naturelPnj = 9; // 9 + 5 = 14 ≥ DD 13 : réussie grâce à l'abri seulement
    const r = await lancer("burning-hands", gobelin);
    if ("error" in r) throw new Error(r.error);
    expect(r.detail.save).toEqual({ ability: "dex", dc: 13, passed: true });
    expect(r.facts.join(" ")).toContain("sauvegarde réussie (abri : +5)");
  });
});

describe("V4-109 — un PNJ contre le sort", () => {
  it("dissipé : aucun dé, aucun emplacement, aucun effet ; le fait le dit", async () => {
    combatEnCours = { id: "combat-1", status: "running", round: 1 };
    contre = { annule: true, faits: ["La mage lance Contresort contre Orbe chromatique de Lyra : sauvegarde de Constitution 9 (dé : 7) contre DD 14, échec. Le sort se dissipe sans effet ; l'emplacement n'est pas dépensé."] };
    const r = await lancer("chromatic-orb", gobelin, 1, undefined, "orbe de froid");
    contre = { annule: false, faits: [] };
    if ("error" in r) throw new Error(r.error);
    expect(appels).toEqual([]);
    expect(r.effects).toEqual([]);
    expect(r.detail.countered).toBe(true);
    expect(r.facts.at(-1)).toContain("Le sort se dissipe");
  });
});

describe("V3.2-213 — les sorts du magicien de niveau 1", () => {
  it("Orbe chromatique : l'énergie nommée par le joueur part avec les dégâts", async () => {
    const r = await lancer("chromatic-orb", gobelin, 1, undefined, "je lance un orbe chromatique de feu sur le gobelin");
    if ("error" in r) throw new Error(r.error);
    expect(typesDegats[0]).toBe("fire");
    expect(r.detail.damage).toMatchObject({ total: 7, damage_type: "fire" });
    expect(r.facts[0]).toBe("Orbe chromatique : énergie feu.");
  });

  it("Orbe chromatique : sans énergie nommée, le moteur choisit et le dit", async () => {
    const r = await lancer("chromatic-orb", gobelin, 1, undefined, "orbe chromatique sur le gobelin");
    if ("error" in r) throw new Error(r.error);
    expect(r.facts[0]).toContain("choisie par le moteur");
  });

  it("Orbe chromatique : deux d8 identiques, l'orbe rebondit vers un autre adversaire, sans emplacement de plus", async () => {
    combatEnCours = { id: "combat-1", status: "running", round: 1 };
    tracesDegats = [[{ text: "3d8 (4, 4, 2) = 10", value: 10 }], [{ text: "3d8 (1, 2, 3) = 6", value: 6 }]];
    const r = await lancer("chromatic-orb", gobelin, 1, undefined, "orbe de froid");
    if ("error" in r) throw new Error(r.error);
    expect(appels).toEqual(["rollSpellAttack", "castSpell:1:degats", "rollSpellAttack", "castSpell:1:degats:gratuit"]);
    expect(r.effects).toEqual([{ action: "deal_damage", who: "participant:g2", amount: 7, damage_type: "cold" }]);
    expect(r.facts.some((f) => f.startsWith("Deux dés identiques : Orbe chromatique rebondit vers"))).toBe(true);
  });

  it("Orbe chromatique : pas de rebond sans dés identiques", async () => {
    combatEnCours = { id: "combat-1", status: "running", round: 1 };
    tracesDegats = [[{ text: "3d8 (1, 4, 2) = 7", value: 7 }]];
    const r = await lancer("chromatic-orb", gobelin);
    if ("error" in r) throw new Error(r.error);
    expect(appels).toEqual(["rollSpellAttack", "castSpell:1:degats"]);
  });

  it("Simulacre de vie : des PV temporaires pour le lanceur, pas des soins", async () => {
    const r = await lancer("false-life", null);
    if ("error" in r) throw new Error(r.error);
    expect(r.effects).toEqual([{ action: "temp_hp", who: "pj", amount: 7 }]);
    expect(r.facts[0]).toBe("Ysolde lance Simulacre de vie : 7 points de vie temporaires.");
  });

  it("Détection de la magie : le moteur dit ce qui rayonne, sans nommer l'objet, et la durée part avec le tour", async () => {
    const r = await lancer("detect-magic", null);
    if ("error" in r) throw new Error(r.error);
    expect(appels).toEqual(["castSpell:1:sans-degats"]);
    expect(r.facts).toContain("Détection de la magie : Ysolde perçoit une faible aura autour de Le marchand (un objet magique). Le nom des objets reste inconnu.");
    expect(r.detail.detect).toEqual({ auras: 1, rounds: 100 });
  });

  it("Élémentalisme : un effet décrit, joué sans être « laissé au récit »", async () => {
    const r = await lancer("elementalism", null, 0);
    if ("error" in r) throw new Error(r.error);
    expect(appels).toEqual(["castSpell:0:sans-degats"]);
    expect(r.detail.described_effect).toBe(true);
    expect(r.facts.some((f) => f.includes("laissé au récit"))).toBe(false);
    expect(r.facts[1]).toContain("Appel d’air : une brise.");
  });
});

describe("V3.2-219 — le grimoire, les sorts préparés et les rituels", () => {
  const grimoire = {
    ...ctx,
    spellcastingData: { __v: 1, sources: [], known: ["detect-magic", "sleep"].map((key) => ({ ref: { kind: "rule", key }, origin: "spellbook" })), prepared: ["sleep"], slot_override: null },
    sheet: { ...ctx.sheet, features: [{ key: "wizard-ritual-adept" }] },
  } as unknown as CharacterActionContext;
  const jouer = (actionId: string, text: string) =>
    castSoloSpell(supabase, { ctx: grimoire, spells: SORTS, campaignId: "camp", callerId: "u", worldId: "w", locale: "fr", choice: { actionId, slotLevel: 1, advantage: "normal" }, target: null, text });

  it("un sort du grimoire non préparé ne part pas avec un emplacement", async () => {
    expect(await jouer("detect-magic", "je lance Détection de la magie")).toEqual({ error: "not_prepared" });
    expect(appels).toEqual([]);
  });

  it("Savoir rituel : en rituel, il part sans emplacement, dix minutes d'incantation", async () => {
    const r = await jouer("detect-magic", "je lance Détection de la magie en rituel");
    if ("error" in r) throw new Error(r.error);
    expect(appels).toEqual(["castSpell:1:sans-degats:gratuit"]);
    expect(r.facts[0]).toBe("Ysolde lance Détection de la magie en rituel : aucun emplacement, 10 minutes d'incantation.");
    expect(r.facts.some((f) => f.startsWith("Emplacement"))).toBe(false);
    expect(r.detail.spell).toMatchObject({ minutes: 10, ritual: true });
  });

  it("un sort sans l'étiquette Rituel ne se lance pas en rituel", async () => {
    expect(await jouer("sleep", "je lance Sommeil en rituel")).toEqual({ error: "not_a_ritual" });
  });

  it("pas de rituel en combat : dix minutes ne tiennent pas dans un round", async () => {
    combatEnCours = { id: "combat-1", status: "running", round: 1 };
    expect(await jouer("detect-magic", "Détection de la magie en rituel")).toEqual({ error: "spell_too_long_for_combat" });
  });
});

describe("les composantes du sort (V3.2-222)", () => {
  const orbe: SpellOption = { ...SORTS.find((x) => x.key === "chromatic-orb")!, components: ["V", "S", "M"], material: { text: "a diamond worth 50+ GP", cost_gp: 50, consumed: false } };
  const appel: SpellOption = { key: "find-familiar", label: "Appel de familier", level: 1, genre: "narrative", concentration: false, slots: unEmplacement, cost: "action", area: null, durationRounds: null, components: ["V", "S", "M"], material: { text: "burning incense worth 10+ GP, which the spell consumes", cost_gp: 10, consumed: true } };
  const inline = (id: string, label: string, extra: Record<string, unknown> = {}) => ({ id, label, qty: 1, ...extra });
  function avec(items: unknown[], extra: Record<string, unknown> = {}) {
    const c = {
      ...ctx,
      spellcastingData: { ...ctx.spellcastingData!, known: [...ctx.spellcastingData!.known, { ref: { kind: "rule", key: "find-familiar" }, origin: "spellbook" }], prepared: [] },
      inventoryBlockRow: { id: "inv", version: 3, display: {}, visibility_level: "public", visibility_scope_id: null },
      inventoryData: { __v: 1, items, containers: [], currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 } },
      ...extra,
    } as unknown as CharacterActionContext;
    return (sort: SpellOption, target: IntentTargetDetail | null) =>
      castSoloSpell(supabase, { ctx: c, spells: [sort], campaignId: "camp", callerId: "u", worldId: "w", locale: "fr", choice: { actionId: sort.key, slotLevel: 1, advantage: "normal" }, target });
  }

  it("réglage coupé : l'Orbe part sans diamant", async () => {
    const r = await avec([])(orbe, gobelin);
    expect("error" in r).toBe(false);
  });

  it("réglage allumé : sans diamant, refus avant tout dé ; avec, il part et le diamant reste", async () => {
    composantesCouteuses = true;
    expect(await avec([])(orbe, gobelin)).toEqual({ error: "costly_component_missing" });
    expect(appels).toEqual([]);
    const r = await avec([inline("d", "Diamant")])(orbe, gobelin);
    expect("error" in r).toBe(false);
    expect(inventairesEcrits).toEqual([]);
  });

  it("réglage allumé : l'encens consumé d'Appel de familier quitte le sac", async () => {
    composantesCouteuses = true;
    const r = await avec([inline("e", "Encens", { qty: 2 })])(appel, null);
    if ("error" in r) throw new Error(r.error);
    expect(inventairesEcrits[0]?.items).toEqual([{ id: "e", label: "Encens", qty: 1 }]);
    expect(r.facts.at(-1)).toBe("Appel de familier consume Encens : retiré du sac.");
    // « Annuler ce tour » rend le sac d'avant le sort.
    expect(r.inventoryBefore?.items).toEqual([{ id: "e", label: "Encens", qty: 2 }]);
  });

  it("toujours : bâillonné, aucun sort à composante V ; deux mains prises, aucun geste (sauf focalisation pour un sort à M)", async () => {
    expect(await avec([], { activeEffects: [{ conditions: ["gagged"] }] })(orbe, gobelin)).toEqual({ error: "mouth_not_free" });
    const deuxMains = [inline("a", "Épée", { equipped: true, slot: "main_hand" }), inline("b", "Torche", { equipped: true, slot: "off_hand" })];
    const sansM: SpellOption = { ...orbe, components: ["V", "S"] };
    expect(await avec(deuxMains)(sansM, gobelin)).toEqual({ error: "hands_not_free" });
    const focale = [inline("a", "Épée", { equipped: true, slot: "main_hand" }), inline("b", "Baguette", { equipped: true, slot: "off_hand" })];
    expect("error" in (await avec(focale)(orbe, gobelin))).toBe(false);
    expect(await avec(focale)(sansM, gobelin)).toEqual({ error: "hands_not_free" });
  });
});

describe("le magicien complet (V4-129)", () => {
  const evocateur = {
    ...ctx,
    sheet: { ...ctx.sheet, features: ["evoker-potent-cantrip", "evoker-sculpt-spells", "evoker-overchannel"].map((key) => ({ key })), halfDamageOnSpellMiss: "cantrip" },
  } as unknown as CharacterActionContext;
  const sorts: SpellOption[] = SORTS.map((s) => (s.key === "burning-hands" ? { ...s, school: "Evocation" } : s.key === "fire-bolt" ? { ...s, school: "Evocation" } : s));
  const mira: IntentTargetDetail = { id: "participant:g2", label: "Mira", ac: 13, hpCurrent: 7, source: "combat" };
  function lancerEvocateur(actionId: string, target: IntentTargetDetail | null, slotLevel: number, targets: IntentTargetDetail[] | undefined, text: string, spells: SpellOption[] = sorts) {
    return castSoloSpell(supabase, { ctx: evocateur, spells, campaignId: "camp", callerId: "u", worldId: "w", locale: "fr", choice: { actionId, slotLevel, advantage: "normal" }, target, ...(targets ? { targets } : {}), text });
  }

  it("Sort mineur appuyé : un Trait de feu raté inflige la moitié de ses dégâts", async () => {
    attaque = { total: 8, isCritical: false, isCriticalFail: false };
    const r = await lancerEvocateur("fire-bolt", gobelin, 0, undefined, "trait de feu");
    if ("error" in r) throw new Error(r.error);
    expect(appels).toEqual(["rollSpellAttack", "castSpell:0:degats"]);
    expect(r.detail.damage).toMatchObject({ total: 3 });
  });

  it("Façonneur de sorts : « en épargnant Mira », Mira réussit d'office et ne subit rien", async () => {
    combatEnCours = { id: "combat-1", status: "running", round: 2 };
    naturels = [2];
    const r = await lancerEvocateur("burning-hands", gobelin, 1, [gobelin, mira], "mains brûlantes sur le gobelin en épargnant Mira");
    if ("error" in r) throw new Error(r.error);
    expect(r.detail.targets).toEqual([
      { id: "participant:g1", label: "Gobelin", passed: false, damage: 7 },
      { id: "participant:g2", label: "Mira", passed: true, damage: 0 },
    ]);
    expect(r.effects.some((e) => "who" in e && e.who === "participant:g2")).toBe(false);
  });

  it("Surcharge : demandée par la phrase, le contrecoup frappe le lanceur", async () => {
    naturelPnj = 2;
    const r = await lancerEvocateur("burning-hands", gobelin, 1, undefined, "je surcharge mes mains brûlantes");
    if ("error" in r) throw new Error(r.error);
    expect(appels).toEqual(["castSpell:1:degats:surcharge"]);
    expect(r.effects).toContainEqual({ action: "deal_damage", who: "pj", amount: 13 });
    expect(r.facts.some((f) => f.includes("Contrecoup"))).toBe(true);
  });

  it("un sort de prédilection part sans emplacement, même quand il n'en reste aucun ; « avec un emplacement » le garde", async () => {
    gratuitAccorde = true;
    const predilection = sorts.map((s) => (s.key === "magic-missile" ? { ...s, freeCast: 1 } : s));
    const r = await lancerEvocateur("magic-missile", gobelin, 1, undefined, "projectile magique", predilection);
    if ("error" in r) throw new Error(r.error);
    expect(r.facts.some((f) => f.includes("sans dépenser d'emplacement"))).toBe(true);
    // Sans emplacement libre (`slots: []`), demander l'emplacement est refusé avant tout dé.
    const refus = await lancerEvocateur("magic-missile", gobelin, 1, undefined, "projectile magique avec un emplacement", predilection);
    expect(refus).toEqual({ error: "no_slot_available" });
  });
});

describe("l'ensorceleur complet : la Métamagie par la phrase (V4-134)", () => {
  const ensorceleur = {
    ...ctx,
    characterData: { choices: { "sorcerer-metamagic.options": ["quickened", "seeking"], "sorcerer-metamagic.options-10": ["careful", "subtle"] } },
    sheet: { ...ctx.sheet, features: [{ key: "sorcerer-metamagic" }], abilities: { cha: { mod: 1 } } },
  } as unknown as CharacterActionContext;
  const lancerEnsorceleur = (actionId: string, target: IntentTargetDetail | null, slotLevel: number, text: string, targets?: IntentTargetDetail[]) =>
    castSoloSpell(supabase, { ctx: ensorceleur, spells: SORTS, campaignId: "camp", callerId: "u", worldId: "w", locale: "fr", choice: { actionId, slotLevel, advantage: "normal" }, target, ...(targets ? { targets } : {}), text });

  it("« trait de feu accéléré » : l'option part avec le lancer, et le sort ne prend que l'action Bonus", async () => {
    const r = await lancerEnsorceleur("fire-bolt", gobelin, 0, "je lance un trait de feu accéléré");
    if ("error" in r) throw new Error(r.error);
    expect(metamagiesDemandees).toEqual([["quickened"]]);
    expect((r.detail.spell as { cost: string }).cost).toBe("bonus");
    expect(r.facts.some((f) => f.startsWith("Métamagie sur Trait de feu : Sort accéléré"))).toBe(true);
  });

  it("une option que l'ensorceleur n'a pas choisie reste un mot du récit", async () => {
    const r = await lancerEnsorceleur("fire-bolt", gobelin, 0, "un trait de feu transmuté en froid");
    if ("error" in r) throw new Error(r.error);
    expect(metamagiesDemandees).toEqual([]);
  });

  it("Sort ciblé : rien sur une touche ; après un raté, l'attaque se relance et se paie", async () => {
    await lancerEnsorceleur("fire-bolt", gobelin, 0, "trait de feu ciblé");
    expect(appels.filter((a) => a === "rollSpellAttack")).toHaveLength(1);
    expect(metamagiesDemandees).toEqual([]);
    appels.length = 0;
    attaque = { total: 8, isCritical: false, isCriticalFail: false };
    const r = await lancerEnsorceleur("fire-bolt", gobelin, 0, "trait de feu ciblé");
    if ("error" in r) throw new Error(r.error);
    expect(appels.filter((a) => a === "rollSpellAttack")).toHaveLength(2);
    expect(metamagiesDemandees).toEqual([["seeking"]]);
  });

  it("Sort prudent : la créature nommée réussit d'office ; les autres sauvent normalement", async () => {
    combatEnCours = { id: "combat-1", status: "running", round: 2 };
    naturels = [2];
    const tobias: IntentTargetDetail = { id: "participant:g2", label: "Tobias", ac: 13, hpCurrent: 7, source: "combat" };
    const r = await lancerEnsorceleur("burning-hands", gobelin, 1, "mains brûlantes prudentes en épargnant Tobias", [gobelin, tobias]);
    if ("error" in r) throw new Error(r.error);
    expect(metamagiesDemandees).toEqual([["careful"]]);
    expect(r.detail.targets).toEqual([
      { id: "participant:g1", label: "Gobelin", passed: false, damage: 7 },
      { id: "participant:g2", label: "Tobias", passed: true, damage: 0 },
    ]);
  });
});

describe("la zone lue sur le plan (V4-120)", () => {
  const alliee: IntentTargetDetail = { id: "participant:a1", label: "Brenna", ac: 15, hpCurrent: 12, source: "combat" };
  const avecSauvegardes = { ...ctx, sheet: { ...ctx.sheet, savingThrows: { ...ctx.sheet.savingThrows, dex: { mod: 2 } } } } as unknown as CharacterActionContext;

  it("Mains brûlantes sur le plan : l'alliée dans le cône est prise sans être nommée ; sans plan, seuls les nommés", async () => {
    combatEnCours = { id: "combat-1", status: "running", round: 2 };
    zoneSurLePlan = ["participant:g1", "participant:a1"];
    naturels = [2, 3];
    const r = await castSoloSpell(supabase, { ctx: avecSauvegardes, spells: SORTS, campaignId: "camp", callerId: "u", worldId: "w", locale: "fr", choice: { actionId: "burning-hands", slotLevel: 1, advantage: "normal" }, target: gobelin, targets: [gobelin], presents: [gobelin, gobelin2, alliee] });
    if ("error" in r) throw new Error(r.error);
    expect(r.effects.filter((e) => e.action === "deal_damage")).toEqual([
      { action: "deal_damage", who: "participant:g1", amount: 7 },
      { action: "deal_damage", who: "participant:a1", amount: 7 },
    ]);
    expect(r.facts).toContain("Mains brûlantes : la zone prend Gobelin et Brenna, d'après le plan.");

    zoneSurLePlan = null;
    naturels = [2];
    const sansPlan = await castSoloSpell(supabase, { ctx: avecSauvegardes, spells: SORTS, campaignId: "camp", callerId: "u", worldId: "w", locale: "fr", choice: { actionId: "burning-hands", slotLevel: 1, advantage: "normal" }, target: gobelin, targets: [gobelin], presents: [gobelin, gobelin2, alliee] });
    if ("error" in sansPlan) throw new Error(sansPlan.error);
    expect(sansPlan.detail.targets).toBeUndefined();
    expect(sansPlan.detail.save).toMatchObject({ passed: false });
  });

  it("le lanceur qui se tient dans sa zone fait sa sauvegarde avec sa fiche, et subit ses dégâts", async () => {
    combatEnCours = { id: "combat-1", status: "running", round: 2 };
    zoneSurLePlan = ["participant:g1", "pj"];
    // Gobelin : 2 (raté) ; Ysolde : 11 + 2 = 13 contre DD 13, réussi (la moitié).
    naturels = [2, 11];
    const r = await castSoloSpell(supabase, { ctx: avecSauvegardes, spells: SORTS, campaignId: "camp", callerId: "u", worldId: "w", locale: "fr", choice: { actionId: "burning-hands", slotLevel: 1, advantage: "normal" }, target: gobelin, presents: [gobelin] });
    if ("error" in r) throw new Error(r.error);
    expect(r.effects).toContainEqual({ action: "deal_damage", who: "pj", amount: 3 });
    expect(r.facts).toContain("Ysolde : sauvegarde réussie, 3 dégâts.");
  });
});

describe("l'attaque de sort qui touche (V4-120)", () => {
  it("ce que la fiche impose à la touche s'applique avec les dégâts ; rien sur un raté", async () => {
    const r = await lancer("rayon-test", gobelin, 1);
    if ("error" in r) throw new Error(r.error);
    expect(r.effects).toEqual([{ action: "apply_condition", who: "participant:g1", key: "poisoned" }]);
    expect(r.facts).toContain("Gobelin : Empoisonné (Rayon nauséeux).");
    expect(r.detail.damage).toMatchObject({ total: 7 });

    attaque = { total: 6, isCritical: false, isCriticalFail: false };
    const rate = await lancer("rayon-test", gobelin, 1);
    if ("error" in rate) throw new Error(rate.error);
    expect(rate.effects).toEqual([]);
  });
});

describe("V4-195 — Couteau de glace : l'éclat explose autour de la cible", () => {
  const couteau: SpellOption = { key: "ice-knife", label: "Couteau de glace", level: 1, genre: "attack", concentration: false, slots: unEmplacement, cost: "action", area: null, durationRounds: null };
  const lanceur = { ...ctx, spellcastingData: { ...(ctx.spellcastingData as object), known: [{ ref: { kind: "rule", key: "ice-knife" }, origin: "spellbook" }] } } as unknown as CharacterActionContext;
  const lancerCouteau = () => castSoloSpell(supabase, { ctx: lanceur, spells: [couteau], campaignId: "camp", callerId: "u", worldId: "w", locale: "fr", choice: { actionId: "ice-knife", slotLevel: 1, advantage: "normal" }, target: gobelin, presents: [gobelin, gobelin2] });

  it("touché : la cible et sa voisine lue sur le plan sauvegardent ; un seul jet de froid pour les deux", async () => {
    combatEnCours = { id: "combat-1", status: "running", round: 2 };
    zoneSurLePlan = ["participant:g1", "participant:g2"];
    const r = await lancerCouteau();
    if ("error" in r) throw new Error(r.error);
    // Sauvegardes : 5 + 0 contre DD 13, ratées ; froid : 2d6 à 5 chacun.
    expect(r.effects.filter((e) => e.action === "deal_damage")).toEqual([
      { action: "deal_damage", who: "participant:g1", amount: 10, damage_type: "cold", from_spell: true },
      { action: "deal_damage", who: "participant:g2", amount: 10, damage_type: "cold", from_spell: true },
    ]);
    expect(r.facts).toContain("Couteau de glace explose : Gobelin et Gobelin 2 — sauvegarde de Dextérité DD 13.");
    expect(r.facts).toContain("Gobelin 2 : sauvegarde ratée, 10 dégâts (froid).");
    expect(r.detail.damage).toMatchObject({ total: 7 });
  });

  it("raté : l'éclat explose quand même ; sans plan, sur la cible seule", async () => {
    attaque = { total: 6, isCritical: false, isCriticalFail: false };
    const r = await lancerCouteau();
    if ("error" in r) throw new Error(r.error);
    expect(r.detail.verdict).toBe("miss");
    expect(r.effects.filter((e) => e.action === "deal_damage")).toEqual([{ action: "deal_damage", who: "participant:g1", amount: 10, damage_type: "cold", from_spell: true }]);
  });
});

describe("V4-195 — Lenteur : un sort à composante somatique peut échouer", () => {
  it("25 % d'échec, le dé du serveur tombe dedans : ni dé ni emplacement, l'action perdue ; un sort sans geste part", async () => {
    const lent = { ...ctx, sheet: { ...ctx.sheet, spellFailureSomatic: 25 } } as unknown as CharacterActionContext;
    const avecGestes = SORTS.map((s) => (s.key === "fire-bolt" ? { ...s, components: ["V", "S"] as ("V" | "S" | "M")[] } : s));
    naturels = [10];
    const r = await castSoloSpell(supabase, { ctx: lent, spells: avecGestes, campaignId: "camp", callerId: "u", worldId: "w", locale: "fr", choice: { actionId: "fire-bolt", slotLevel: 0, advantage: "normal" }, target: gobelin });
    if ("error" in r) throw new Error(r.error);
    expect(r.facts).toContain("Ysolde lance Trait de feu, mais ses gestes trop lents le font échouer (25 % de chances) : l'action est perdue, pas l'emplacement.");
    expect(appels).toEqual([]);
    const sansGeste = await castSoloSpell(supabase, { ctx: lent, spells: SORTS, campaignId: "camp", callerId: "u", worldId: "w", locale: "fr", choice: { actionId: "fire-bolt", slotLevel: 0, advantage: "normal" }, target: gobelin });
    if ("error" in sansGeste) throw new Error(sansGeste.error);
    expect(appels).toContain("rollSpellAttack");
  });
});

describe("V4-195 — Murmures dissonants : la cible qui rate fuit par sa Réaction", () => {
  const murmures: SpellOption = { key: "dissonant-whispers", label: "Murmures dissonants", level: 1, genre: "save", concentration: false, slots: unEmplacement, cost: "action", area: null, durationRounds: null };
  const barde = { ...ctx, spellcastingData: { ...ctx.spellcastingData!, known: [...ctx.spellcastingData!.known, { ref: { kind: "rule", key: "dissonant-whispers" }, origin: "spellbook" }] } } as unknown as CharacterActionContext;
  const jouer = () => castSoloSpell(supabase, { ctx: barde, spells: [...SORTS, murmures], campaignId: "camp", callerId: "u", worldId: "w", locale: "fr", choice: { actionId: "dissonant-whispers", slotLevel: 1, advantage: "normal" }, target: gobelin });

  it("ratée, encore debout : sa Réaction part, elle s'éloigne du lanceur de toute sa Vitesse", async () => {
    combatEnCours = { id: "combat-1", status: "running", round: 1 };
    reactionLibre = true;
    reactionsDepensees.length = 0;
    degats = { total: 3 };
    naturelPnj = 2;
    const r = await jouer();
    if ("error" in r) throw new Error(r.error);
    expect(reactionsDepensees).toEqual(["g1"]);
    expect(poussees).toEqual([{ cibleId: "participant:g1", metres: expect.any(Number), sens: "eloigner" }]);
  });

  it("sans Réaction libre, elle reste ; réussie, rien", async () => {
    combatEnCours = { id: "combat-1", status: "running", round: 1 };
    reactionLibre = false;
    degats = { total: 3 };
    naturelPnj = 2;
    const r = await jouer();
    if ("error" in r) throw new Error(r.error);
    expect(r.facts).toContain("Gobelin n'a plus de Réaction : pas de fuite.");
    expect(poussees).toEqual([]);
    reactionLibre = true;
    naturelPnj = 19;
    await jouer();
    expect(poussees).toEqual([]);
  });
});

describe("V4-113 — un sort qui pousse ou qui téléporte", () => {
  it("Vague tonnante (sauvegarde ratée) : la cible recule de 3 m depuis le lanceur, la zone revient à la boucle", async () => {
    poussePush = { metres: 3, direction: "away" };
    naturelPnj = 2;
    const r = await lancer("burning-hands", gobelin);
    if ("error" in r) throw new Error(r.error);
    expect(poussees).toEqual([{ cibleId: "participant:g1", metres: 3, sens: "eloigner" }]);
    expect(r.facts).toContain("Gobelin recule de 3 m.");
    expect(r.zonesForcees).toEqual({ g1: "near" });
  });

  it("sauvegarde réussie : pas de recul", async () => {
    poussePush = { metres: 3, direction: "away" };
    naturelPnj = 19;
    const r = await lancer("burning-hands", gobelin);
    if ("error" in r) throw new Error(r.error);
    expect(poussees).toEqual([]);
    expect(r.zonesForcees).toBeUndefined();
  });

  it("Foulée brumeuse : sans cible, sans dégâts, 9 m vers un point vu", async () => {
    premiersEffets.set("misty-step", { teleport: { range_m: 9 } });
    const r = await lancer("misty-step", null, 2);
    if ("error" in r) throw new Error(r.error);
    expect(appels).toEqual(["castSpell:2:sans-degats"]);
    expect(teleports).toEqual([{ porteeM: 9, decrit: false, compagnonsMax: 0 }]);
    expect(r.facts).toContain("Ysolde se téléporte loin de ses adversaires.");
    expect(r.zonesForcees).toEqual({ g1: "far" });
    expect(r.detail.teleport).toEqual({ range_m: 9, to: "seen" });
  });

  it("Porte dimensionnelle : 150 m, un lieu décrit, un compagnon", async () => {
    premiersEffets.set("dimension-door", { teleport: { range_m: 150, to: "described", companions: 1 } });
    const r = await lancer("dimension-door", null, 4);
    if ("error" in r) throw new Error(r.error);
    expect(teleports).toEqual([{ porteeM: 150, decrit: true, compagnonsMax: 1 }]);
  });
});

describe("V4-151 — les mots de pouvoir en solo", () => {
  const neuf = [{ level: 9, remaining: 1, pool: "slots" as const }];
  const MOTS: SpellOption[] = [
    { key: "power-word-kill", label: "Mot de pouvoir mortel", level: 9, genre: "threshold", concentration: false, slots: neuf, cost: "action", area: null, durationRounds: null },
    { key: "power-word-stun", label: "Mot de pouvoir étourdissant", level: 8, genre: "threshold", concentration: false, slots: [{ level: 8, remaining: 1, pool: "slots" as const }], cost: "action", area: null, durationRounds: null },
    { key: "power-word-heal", label: "Mot de pouvoir guérisseur", level: 9, genre: "heal", concentration: false, slots: neuf, cost: "action", area: null, durationRounds: null },
  ];
  const barde = (verbe: boolean) =>
    ({
      ...ctx,
      spellcastingData: { ...ctx.spellcastingData, known: MOTS.map((m) => ({ ref: { kind: "rule", key: m.key }, origin: "spellbook" })) },
      sheet: { ...ctx.sheet, features: verbe ? [{ key: "bard-words-of-creation" }] : [], hitPoints: { max: 150 }, spellcasting: { ability: "cha", saveDc: 19, attackBonus: 11, slots: { 8: 1, 9: 1 } } },
    }) as unknown as CharacterActionContext;
  const prononcer = (c: CharacterActionContext, key: string, niveau: number, cibles: IntentTargetDetail[]) =>
    castSoloSpell(supabase, { ctx: c, spells: MOTS, campaignId: "camp", callerId: "u", worldId: "w", locale: "fr", choice: { actionId: key, slotLevel: niveau, advantage: "normal" }, target: cibles[0] ?? null, targets: cibles });

  beforeEach(() => {
    combatEnCours = { id: "combat-1", status: "running", round: 2, turn_index: 0 } as typeof combatEnCours;
    comptesEcrits.length = 0;
  });

  it("un barde de niveau 20 lance Mot de pouvoir mortel sur deux gobelins à 3 m l'un de l'autre : les deux meurent", async () => {
    lignesDuCombat[0]!.pos_x = 0;
    lignesDuCombat[0]!.pos_y = 0;
    lignesDuCombat[1]!.pos_x = 3;
    lignesDuCombat[1]!.pos_y = 0;
    const r = await prononcer(barde(true), "power-word-kill", 9, [gobelin, gobelin2]);
    if ("error" in r) throw new Error(r.error);
    expect(r.effects.filter((e) => e.action === "deal_damage")).toEqual([
      { action: "deal_damage", who: "participant:g1", amount: 14, lethal: true },
      { action: "deal_damage", who: "participant:g2", amount: 14, lethal: true },
    ]);
    expect(r.facts).toContain("Gobelin meurt.");
    expect(r.facts).toContain("Gobelin 2 meurt.");
  });

  it("sans le Verbe de la création, ou trop loin, une seule cible", async () => {
    const seul = await prononcer(barde(false), "power-word-kill", 9, [gobelin, gobelin2]);
    if ("error" in seul) throw new Error(seul.error);
    expect(seul.effects.filter((e) => e.action === "deal_damage").map((e) => ("who" in e ? e.who : null))).toEqual(["participant:g1"]);
    lignesDuCombat[0]!.pos_x = 0;
    lignesDuCombat[0]!.pos_y = 0;
    lignesDuCombat[1]!.pos_x = 6;
    lignesDuCombat[1]!.pos_y = 0;
    const loin = await prononcer(barde(true), "power-word-kill", 9, [gobelin, gobelin2]);
    if ("error" in loin) throw new Error(loin.error);
    expect(loin.effects.filter((e) => e.action === "deal_damage")).toHaveLength(1);
    expect(loin.facts.some((f) => f.includes("plus de 3 m"))).toBe(true);
  });

  it("au-dessus de 100 PV : les dégâts psychiques", async () => {
    lignesDuCombat[0]!.hp_current = 180;
    lignesDuCombat[0]!.hp_max = 200;
    const r = await prononcer(barde(false), "power-word-kill", 9, [gobelin]);
    if ("error" in r) throw new Error(r.error);
    expect(r.effects).toEqual([{ action: "deal_damage", who: "participant:g1", amount: 7, damage_type: "psychic" }]);
  });

  it("Mot de pouvoir étourdissant : Étourdi posé avec sa sauvegarde de Constitution répétée", async () => {
    effetsPoses.length = 0;
    const r = await prononcer(barde(false), "power-word-stun", 8, [gobelin]);
    if ("error" in r) throw new Error(r.error);
    expect(r.effects).toContainEqual({ action: "apply_condition", who: "participant:g1", key: "stunned" });
    expect(effetsPoses).toHaveLength(1);
    expect(r.facts.some((f) => f.includes("Constitution DD 19"))).toBe(true);
  });

  it("Mot de pouvoir guérisseur : tous les PV rendus et les états levés", async () => {
    lignesDuCombat[0]!.hp_current = 2;
    const r = await prononcer(barde(false), "power-word-heal", 9, [gobelin]);
    if ("error" in r) throw new Error(r.error);
    expect(r.effects).toContainEqual({ action: "heal", who: "participant:g1", amount: 5 });
    // Debout : À terre n'est pas levé, et sa Réaction n'est pas dépensée.
    expect(r.effects.filter((e) => e.action === "remove_condition")).toHaveLength(5);
    expect(comptesEcrits).toHaveLength(0);
  });

  it("Mot de pouvoir guérisseur sur une cible à terre : elle se relève en dépensant sa Réaction", async () => {
    Object.assign(lignesDuCombat[0]!, { hp_current: 0, conditions: ["prone", "unconscious"], turn_usage: { reaction_at: null, once: {} }, label: "Gobelin" });
    const r = await prononcer(barde(false), "power-word-heal", 9, [gobelin]);
    if ("error" in r) throw new Error(r.error);
    expect(r.effects).toContainEqual({ action: "remove_condition", who: "participant:g1", key: "prone" });
    expect(r.facts.join(" ")).toContain("se relève en dépensant sa Réaction");
    expect(comptesEcrits[0]).toMatchObject({ id: "g1", turnUsage: { reaction_at: "2:0" } });
  });

  it("Mot de pouvoir guérisseur sur une cible à terre qui a déjà réagi ce round : elle reste à terre", async () => {
    Object.assign(lignesDuCombat[0]!, { hp_current: 0, conditions: ["prone"], turn_usage: { reaction_at: "2:0", once: {} }, label: "Gobelin" });
    const r = await prononcer(barde(false), "power-word-heal", 9, [gobelin]);
    if ("error" in r) throw new Error(r.error);
    expect(r.effects.some((e) => e.action === "remove_condition" && e.key === "prone")).toBe(false);
    expect(r.facts.join(" ")).toContain("reste à terre");
    expect(comptesEcrits).toHaveLength(0);
  });
});

describe("V4-197 — Embuscade magique en solo : désavantage si le lanceur est Invisible ou Caché au lancer", () => {
  const embuscade = {
    ...ctx,
    sheet: { ...ctx.sheet, features: [{ key: "arnaqueur-embuscade", forcedSaveFailures: [{ imposed_by_caster: false, caster_condition: "invisible", outcome: "disadvantage" }] }] },
  } as unknown as CharacterActionContext;
  const lancerCache = (etats: string[]) => {
    combatEnCours = { id: "combat-1", status: "running", round: 2 };
    lignesDuCombat = [...LIGNES_DE_BASE.map((l) => ({ ...l })), { id: "p1", entity_id: "pj", ac: 15, hp_current: 20, hp_max: 20, temp_hp: 0, pos_x: null, pos_y: null, conditions: etats } as (typeof lignesDuCombat)[number]];
    naturels.push(18, 3);
    return castSoloSpell(supabase, { ctx: embuscade, spells: SORTS, campaignId: "camp", callerId: "u", worldId: "w", locale: "fr", choice: { actionId: "hold-person", slotLevel: 1, advantage: "normal" }, target: gobelin });
  };

  it("Caché au lancer : deux d20, le plus bas gardé, et la phrase le dit", async () => {
    const r = await lancerCache(["hidden"]);
    if ("error" in r) throw new Error(r.error);
    expect(effetsPoses).toHaveLength(1);
    expect(r.facts.some((f) => f.includes("désavantage") && f.includes("Ysolde"))).toBe(true);
  });

  it("vu au lancer : le premier d20 seul", async () => {
    const r = await lancerCache([]);
    if ("error" in r) throw new Error(r.error);
    expect(effetsPoses).toEqual([]);
  });
});

describe("V4-195 — Sanctuaire sur la cible d'un sort du personnage", () => {
  it("sauvegarde ratée : le sort part (et se paie) sans jet ni dégâts", async () => {
    sanctuaireLu = { fait: "Le Sanctuaire du Gobelin retient Ysolde (sauvegarde de Sagesse : 8 (dé : 6) contre DD 13) : l'attaque est perdue.", perdue: true };
    const r = await lancer("fire-bolt", gobelin, 0);
    if ("error" in r) throw new Error(r.error);
    expect(appels).toEqual(["castSpell:0:sans-degats"]);
    expect(r.facts).toContain(sanctuaireLu.fait);
    expect(r.detail.damage).toBeUndefined();
  });

  it("sauvegarde réussie : le sort se joue comme d'habitude", async () => {
    sanctuaireLu = { fait: "Le Sanctuaire du Gobelin ne retient pas Ysolde.", perdue: false };
    const r = await lancer("fire-bolt", gobelin, 7);
    if ("error" in r) throw new Error(r.error);
    expect(appels).toEqual(["rollSpellAttack", "castSpell:0:degats"]);
    expect(r.facts[0]).toContain("ne retient pas");
  });
});
