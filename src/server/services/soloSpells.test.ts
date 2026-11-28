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

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/runtimeState", () => ({ getRuntimeState: async () => ({ state: { spell_slots_used: {} } }) }));
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypeForEntities: async () => [{ data: { __v: 1, size: "M", creature_type: "humanoid", ac: { value: 12 }, hp: { value: 9 }, speed: "9 m", abilities: { str: 10, dex: 14, con: 10, int: 10, wis: 10, cha: 10 } } }],
}));
vi.mock("@/src/server/repos/combats", () => ({ listCombatsForCampaign: async () => [], listCombatParticipants: async () => [] }));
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
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: () => naturelPnj - 1 } }));
vi.mock("@/src/server/services/characterActions", () => ({
  rollSpellAttack: async () => {
    appels.push("rollSpellAttack");
    return { attack: { ...attaque, expression: "1d20 + {mod}", trace: [{ text: "d20", value: attaque.total - 5 }] }, recorded: true };
  },
  castSpell: async (_s: unknown, p: { slotLevel: number; rollDamage?: boolean }) => {
    appels.push(`castSpell:${p.slotLevel}:${p.rollDamage === false ? "sans-degats" : "degats"}`);
    return { slotLevelConsumed: p.slotLevel, remainingSlots: 1, damage: p.rollDamage === false || !degats ? undefined : { ...degats, expression: "1d10", trace: [] }, concentration };
  },
  readSpellMechanics: async () => ({ save: { ability: "dex", effectOnSuccess: "half" }, hasFormula: true, target: { immune_conditions_block: ["prone"] } }),
}));

const { castSoloSpell } = await import("./soloSpells");
const supabase = {} as SupabaseClient<Database>;

const ctx = {
  entityId: "pj",
  entityName: "Ysolde",
  rulesetId: "rs",
  spellcastingData: { __v: 1, sources: [], known: ["fire-bolt", "burning-hands", "cure-wounds", "light", "magic-missile"].map((key) => ({ ref: { kind: "rule", key }, origin: "spellbook" })), prepared: [], slot_override: null },
  sheet: { grantedSpells: [], spellcasting: { ability: "int", saveDc: 13, attackBonus: 5, slots: { 1: 2 } } },
} as unknown as CharacterActionContext;

const unEmplacement = [{ level: 1, remaining: 1, pool: "slots" as const }];
const SORTS: SpellOption[] = [
  { key: "fire-bolt", label: "Trait de feu", level: 0, genre: "attack", concentration: false, slots: [] },
  { key: "light", label: "Lumière", level: 0, genre: "narrative", concentration: false, slots: [] },
  { key: "burning-hands", label: "Mains brûlantes", level: 1, genre: "save", concentration: false, slots: unEmplacement },
  { key: "cure-wounds", label: "Soins", level: 1, genre: "heal", concentration: false, slots: unEmplacement },
  { key: "magic-missile", label: "Projectile magique", level: 1, genre: "damage", concentration: false, slots: [] },
];
const gobelin: IntentTargetDetail = { id: "participant:g1", label: "Gobelin", ac: 13, hpCurrent: 7, source: "combat" };
const mabelle: IntentTargetDetail = { id: "entity:mabelle", label: "Mabelle", ac: null, hpCurrent: null, source: "scene" };

function lancer(actionId: string, target: IntentTargetDetail | null, slotLevel = 1) {
  return castSoloSpell(supabase, { ctx, spells: SORTS, campaignId: "camp", callerId: "u", worldId: "w", locale: "fr", choice: { actionId, slotLevel, advantage: "normal" }, target });
}

beforeEach(() => {
  appels.length = 0;
  attaque = { total: 17, isCritical: false, isCriticalFail: false };
  degats = { total: 7 };
  concentration = undefined;
  naturelPnj = 5;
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
