import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { CombatParticipantRow, CombatRow } from "@/src/server/repos/combats";

/**
 * V4-67 (esquisse A) — Se tenir prêt à la table : déclencher depuis le rappel
 * du MJ (le serveur lance, la réaction se date, la préparation tombe), refusé
 * quand elle ne vaut plus. Base simulée, comme `opportunitesTable.test.ts`.
 */

// V4-124 : les états du ruleset, sans base : ceux du SRD.
vi.mock("@/src/server/services/definitionsDEtats", async () => {
  const { SRD_CONDITION_EFFECTS } = await import("@/src/core/rules/etats");
  return { definitionsDEtatsDeLaCampagne: async () => SRD_CONDITION_EFFECTS, definitionsDEtatsDuRuleset: async () => SRD_CONDITION_EFFECTS };
});
vi.mock("server-only", () => ({}));

const ligne = (p: Partial<CombatParticipantRow> & { id: string }): CombatParticipantRow =>
  ({
    combat_id: "c", source_kind: "entity", entity_id: null, rule_key: null, label: p.id, initiative: 10, ac: 12, hp_max: 10, hp_current: 10, temp_hp: 0,
    conditions: [], concentration: null, resources_used: {}, turn_usage: { reaction_at: null, once: {} }, is_ally: false, display_order: 0, created_at: "",
    pos_x: null, pos_y: null, hidden_from_players: false, stealth_total: null, form: null, summoned_by: null, controlled_by: null, source_rule_key: null,
    ...p,
  }) as CombatParticipantRow;

const GOBELIN = {
  __v: 1, size: "Small", creature_type: "humanoid", ac: { value: 15 }, hp: { value: 7 }, legendary_actions: [], reactions: [], traits: [],
  abilities: { str: 8, dex: 14, con: 10, int: 10, wis: 8, cha: 8 }, speed: "30 ft.",
  actions: [{ name: "Cimeterre", text: "Melee Attack Roll: +4, reach 5 ft. Hit: 5 (1d6 + 2) Slashing damage." }],
};

let lignes: CombatParticipantRow[] = [];
let estMj = true;
let vueJoueuse: { id: string; side: string; entity_id: string | null; mine: boolean }[] = [];
const ecritures: { id: string; turnUsage: unknown }[] = [];
const signes: unknown[] = [];
const effets: unknown[] = [];
const journal: { note: string }[] = [];
let naturel = 15;
const combat = { id: "c", campaign_id: "camp", status: "running", round: 2, turn_index: 0, session_id: "s" } as unknown as CombatRow;

vi.mock("@/src/server/repos/combats", () => ({
  getCombatById: async () => combat,
  listCombatParticipants: async () => lignes,
  listPlayerCombatViewRows: async () => vueJoueuse,
  getCombatParticipantById: async (_s: unknown, id: string) => lignes.find((l) => l.id === id) ?? null,
  updateCombatParticipant: async (_s: unknown, id: string, patch: { turnUsage: unknown }) => {
    ecritures.push({ id, turnUsage: patch.turnUsage });
    return {};
  },
}));
vi.mock("@/src/server/repos/campaigns", () => ({
  listCampaignCharacters: async () => [{ entity_id: "kaelis", is_pc: true }],
  getClaimedCharacterEntityId: async () => "kaelis",
}));
vi.mock("@/src/server/repos/blocks", () => ({ listBlocksByTypeForEntities: async (_s: unknown, ids: string[]) => ids.filter((i) => i === "gob").map((entity_id) => ({ entity_id, data: GOBELIN })) }));
vi.mock("@/src/server/services/combats", () => ({
  orderParticipants: (l: CombatParticipantRow[]) => l,
  checkCombatAccess: async () => (estMj ? "ok" : "forbidden"),
  getParticipantCharacteristics: async () => ({ kind: "none" }),
  journalCombatEvent: async (_s: unknown, _c: unknown, e: { note: string }) => {
    journal.push(e);
  },
}));
vi.mock("@/src/server/services/engineSigning", () => ({
  readCombatParticipantsSigned: async () => lignes,
  applySignedEngineChange: async (_s: unknown, p: { changes: unknown[] }) => {
    signes.push(...p.changes);
  },
}));
vi.mock("@/src/server/services/jetDuPjEnReaction", () => ({ jetAuPassageDuPj: async () => ({ phrase: "Kaëlis frappe le gobelin au passage (attaque d'opportunité) avec Épée longue : 17 (dé : 12) contre CA 15 — touché. Dégâts : 8.", degats: 8 }) }));
vi.mock("@/src/server/services/targetedRoll", () => ({
  applyResolvedEffects: async (_s: unknown, p: { effects: unknown[] }) => {
    effets.push(...p.effects);
    return { changes: [] };
  },
}));
const fenetre: { kind: "window"; windowId: string } | { kind: "continue"; roll: Record<string, unknown>; automatic: unknown[] } | null = null;
const fenetresOuvertes: Record<string, unknown>[] = [];
vi.mock("@/src/server/services/rollWindows", () => ({
  gatherReactors: async () => ({ candidates: [] }),
  interveneOnRoll: async (_s: unknown, p: Record<string, unknown>) => {
    fenetresOuvertes.push(p);
    return fenetre ?? { kind: "continue", roll: p.roll, automatic: [] };
  },
}));
vi.mock("@/src/server/services/characterActions", () => ({ resolveCharacterActionContext: async () => null }));
vi.mock("@/src/server/services/turnBudgetWrite", () => ({ preparerPour: async () => ({ over: false, budget: {} }) }));
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: (n: number) => Math.min(naturel, n) - 1 } }));

const { declencherALaTable, preparerALaTable } = await import("./sePreparerTable");
const supabase = {} as SupabaseClient<Database>;

// Ordre du tour : Kaëlis (0), le gobelin (1). Au round 2, c'est le tour du gobelin.
const tourDuGobelin = () => Object.assign(combat, { round: 2, turn_index: 1 });
const kaelis = (p: Partial<CombatParticipantRow> = {}) =>
  ligne({ id: "lk", entity_id: "kaelis", label: "Kaëlis", is_ally: true, ac: 16, pos_x: 5, pos_y: 5, turn_usage: { reaction_at: null, once: { "pret:approche:attaque": "2:0" } }, ...p });
const gobelin = (p: Partial<CombatParticipantRow> = {}) => ligne({ id: "lg", entity_id: "gob", label: "le gobelin", pos_x: 6, pos_y: 5, ...p });
const declencher = (participantId = "lk", cibleId = "lg") => declencherALaTable(supabase, { campaignId: "camp", combatId: "c", participantId, cibleId, userId: "mj", locale: "fr" });

beforeEach(() => {
  tourDuGobelin();
  lignes = [kaelis(), gobelin()];
  estMj = true;
  vueJoueuse = [{ id: "lk", side: "ally", entity_id: "kaelis", mine: false }];
  ecritures.length = 0;
  signes.length = 0;
  effets.length = 0;
  journal.length = 0;
  naturel = 15;
});

describe("V4-67 (table) — déclencher l'action préparée", () => {
  it("le gobelin approche : Kaëlis frappe avec sa réaction, la préparation tombe, les dégâts partent", async () => {
    const r = await declencher();
    expect(r).toEqual({ ok: true, faits: [expect.stringContaining("Kaëlis frappe")] });
    expect(ecritures).toEqual([{ id: "lk", turnUsage: { reaction_at: "2:1", once: {} } }]);
    expect(effets).toEqual([{ action: "deal_damage", who: "participant:lg", amount: 8 }]);
    expect(journal[0]!.note).toContain("Kaëlis frappe");
  });

  it("un monstre qui tenait une attaque prête frappe de sa meilleure attaque au contact", async () => {
    Object.assign(combat, { round: 3, turn_index: 0 });
    lignes = [kaelis({ turn_usage: { reaction_at: null, once: {} } }), gobelin({ turn_usage: { reaction_at: null, once: { "pret:approche:attaque": "2:1" } } })];
    const r = await declencher("lg", "lk");
    expect(r.ok && r.faits[0]).toMatch(/^le gobelin frappe Kaëlis \(action préparée\) avec Cimeterre : 19 \(dé : 15\) contre CA 16 — touché/);
  });

  it("un déplacement préparé : seule la réaction se date, le MJ déplace le jeton", async () => {
    lignes = [kaelis({ turn_usage: { reaction_at: null, once: { "pret:attaque:recul": "2:0" } } }), gobelin()];
    const r = await declencher();
    expect(r.ok && r.faits[0]).toContain("Kaëlis se déplace avec sa réaction");
    expect(effets).toEqual([]);
  });

  it("perdue (son tour suivant), réaction déjà prise, ou demandé par une joueuse : refusé, rien n'est écrit", async () => {
    Object.assign(combat, { round: 3, turn_index: 1 });
    expect(await declencher()).toEqual({ ok: false, reason: "plus_en_attente" });
    tourDuGobelin();
    lignes = [kaelis({ turn_usage: { reaction_at: "2:1", once: { "pret:approche:attaque": "2:0" } } }), gobelin()];
    expect(await declencher()).toEqual({ ok: false, reason: "plus_en_attente" });
    estMj = false;
    expect(await declencher()).toEqual({ ok: false, reason: "forbidden" });
    expect(ecritures).toEqual([]);
  });
});

describe("V4-67 (table) — préparer", () => {
  it("une joueuse prépare pour son personnage ; pour un autre, refusé", async () => {
    estMj = false;
    expect(await preparerALaTable(supabase, { campaignId: "camp", combatId: "c", participantId: "lk", declencheur: "approche", action: "attaque", userId: "u", locale: "fr" })).toEqual({ ok: true, over: false, interdit: null });
    expect(journal[0]!.note).toBe("Kaëlis tient une action prête : une attaque, dès qu'un ennemi arrive à sa portée.");
    vueJoueuse = [{ id: "lk", side: "ally", entity_id: "autre", mine: false }];
    expect(await preparerALaTable(supabase, { campaignId: "camp", combatId: "c", participantId: "lk", declencheur: "approche", action: "attaque", userId: "u", locale: "fr" })).toEqual({ ok: false, reason: "not_yours" });
  });
});
