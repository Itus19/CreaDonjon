import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import type { IntentTargetDetail, SpellOption } from "@/lib/solo/types";

/**
 * V3.2-96 — La base et la fiche jouable sont simulées : on vérifie l'ORDRE
 * (un refus avant tout dé ne dépense rien) et ce que le tour rend à la
 * boucle (faits, dégâts, soins, effet laissé au récit).
 */

const appels: string[] = [];
let attaque = { total: 17, isCritical: false, isCriticalFail: false };
let degats: { total: number } | undefined = { total: 7 };
let concentration: { current: { spell_key: string; label: string }; broken: { spell_key: string; label: string } | null } | undefined;
let naturelPnj = 5;
/** Les naturels des PNJ, dans l'ordre des jets ; vide : `naturelPnj`. */
let naturels: number[] = [];
let combatEnCours: { id: string; status: string; round: number } | null = null;
/** V3.2-127 : l'abri que le plan donne à chaque cible ; absent, aucun plan. */
let abri: { level: string; bonus: number | null } | null = null;
const effetsPoses: { bearer: unknown; duration: unknown; payload: { concentration: boolean; source: string; conditions: string[] } }[] = [];

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/runtimeState", () => ({ getRuntimeState: async () => ({ state: { spell_slots_used: {} } }) }));
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypeForEntities: async () => [{ data: { __v: 1, size: "M", creature_type: "humanoid", ac: { value: 12 }, hp: { value: 9 }, speed: "9 m", abilities: { str: 10, dex: 14, con: 10, int: 10, wis: 10, cha: 10 } } }],
}));
vi.mock("@/src/server/repos/combats", () => ({
  listCombatsForCampaign: async () => (combatEnCours ? [combatEnCours] : []),
  listCombatParticipants: async () => [
    { id: "g1", entity_id: "gob-1" },
    { id: "g2", entity_id: "gob-2" },
  ],
}));
vi.mock("@/src/server/repos/activeEffects", () => ({
  insertFeatureEffect: async (_s: unknown, e: { bearer: unknown; duration: unknown; payload: { concentration: boolean; source: string; conditions: string[] } }) => {
    effetsPoses.push(e);
    return {};
  },
}));
vi.mock("@/src/server/repos/campaigns", () => ({ listCampaignCharacters: async () => [] }));
vi.mock("@/src/server/services/rules", () => ({ resolveEntryBlocksInRulesetBatch: async () => new Map() }));
vi.mock("@/src/server/services/referenceChips", () => ({ resolveRuleNames: async () => new Map() }));
vi.mock("@/src/server/services/participantSave", () => ({ targetSaveBonus: async () => ({ bonus: 0, hint: null, dice: [] }) }));
vi.mock("@/src/server/services/soloCombatOpening", () => ({
  ouvrirCombatSolo: async () => {
    appels.push("ouvrirCombatSolo");
    return { combatId: "combat-1", cibleAc: 13, fait: "Le combat s'ouvre." };
  },
}));
vi.mock("@/src/server/services/scenePlan", () => ({ abriDeLaCible: async () => abri }));
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: () => (naturels.shift() ?? naturelPnj) - 1 } }));
vi.mock("@/src/server/services/characterActions", () => ({
  rollSpellAttack: async () => {
    appels.push("rollSpellAttack");
    return { attack: { ...attaque, expression: "1d20 + {mod}", trace: [{ text: "d20", value: attaque.total - 5 }] }, recorded: true };
  },
  castSpell: async (_s: unknown, p: { slotLevel: number; rollDamage?: boolean }) => {
    appels.push(`castSpell:${p.slotLevel}:${p.rollDamage === false ? "sans-degats" : "degats"}`);
    return { slotLevelConsumed: p.slotLevel, remainingSlots: 1, damage: p.rollDamage === false || !degats ? undefined : { ...degats, expression: "1d10", trace: [] }, concentration };
  },
  readSpellMechanics: async () => ({ save: { ability: "dex", effectOnSuccess: "half" }, hasFormula: true, target: { immune_conditions_block: ["prone"] }, repeatSave: true }),
}));

const { castSoloSpell } = await import("./soloSpells");
const supabase = {} as SupabaseClient<Database>;

const ctx = {
  entityId: "pj",
  entityName: "Ysolde",
  rulesetId: "rs",
  spellcastingData: { __v: 1, sources: [], known: ["fire-bolt", "burning-hands", "cure-wounds", "light", "magic-missile", "hold-person", "alarm"].map((key) => ({ ref: { kind: "rule", key }, origin: "spellbook" })), prepared: [], slot_override: null },
  sheet: { grantedSpells: [], spellcasting: { ability: "int", saveDc: 13, attackBonus: 5, slots: { 1: 2 } } },
} as unknown as CharacterActionContext;

const unEmplacement = [{ level: 1, remaining: 1, pool: "slots" as const }];
const SORTS: SpellOption[] = [
  { key: "fire-bolt", label: "Trait de feu", level: 0, genre: "attack", concentration: false, slots: [], cost: "action", area: null, durationRounds: null },
  { key: "light", label: "Lumière", level: 0, genre: "narrative", concentration: false, slots: [], cost: "action", area: null, durationRounds: null },
  { key: "burning-hands", label: "Mains brûlantes", level: 1, genre: "save", concentration: false, slots: unEmplacement, cost: "action", area: { type: "cone", size: 15 }, durationRounds: null },
  { key: "cure-wounds", label: "Soins", level: 1, genre: "heal", concentration: false, slots: unEmplacement, cost: "action", area: null, durationRounds: null },
  { key: "magic-missile", label: "Projectile magique", level: 1, genre: "damage", concentration: false, slots: [], cost: "action", area: null, durationRounds: null },
  { key: "hold-person", label: "Immobilisation de personne", level: 1, genre: "save", concentration: true, slots: unEmplacement, cost: "action", area: null, durationRounds: 10 },
  { key: "alarm", label: "Alarme", level: 1, genre: "narrative", concentration: false, slots: unEmplacement, cost: "long", area: null, durationRounds: null },
];
const gobelin: IntentTargetDetail = { id: "participant:g1", label: "Gobelin", ac: 13, hpCurrent: 7, source: "combat" };
const gobelin2: IntentTargetDetail = { id: "participant:g2", label: "Gobelin 2", ac: 13, hpCurrent: 7, source: "combat" };
const mabelle: IntentTargetDetail = { id: "entity:mabelle", label: "Mabelle", ac: null, hpCurrent: null, source: "scene" };

function lancer(actionId: string, target: IntentTargetDetail | null, slotLevel = 1, targets?: IntentTargetDetail[]) {
  return castSoloSpell(supabase, { ctx, spells: SORTS, campaignId: "camp", callerId: "u", worldId: "w", locale: "fr", choice: { actionId, slotLevel, advantage: "normal" }, target, ...(targets ? { targets } : {}) });
}

beforeEach(() => {
  appels.length = 0;
  attaque = { total: 17, isCritical: false, isCriticalFail: false };
  degats = { total: 7 };
  concentration = undefined;
  naturelPnj = 5;
  naturels = [];
  combatEnCours = null;
  effetsPoses.length = 0;
  abri = null;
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
  it("une attaque de sort qui touche : le jet, puis l'emplacement et les dégâts, pour la cible", async () => {
    const r = await lancer("fire-bolt", gobelin, 7);
    if ("error" in r) throw new Error(r.error);
    // Un sort mineur part au niveau 0, quoi que le client envoie.
    expect(appels).toEqual(["rollSpellAttack", "castSpell:0:degats"]);
    expect(r.detail.verdict).toBe("hit");
    expect(r.detail.damage).toMatchObject({ total: 7 });
    expect(r.facts[0]).toContain("contre CA 13 — touché");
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
