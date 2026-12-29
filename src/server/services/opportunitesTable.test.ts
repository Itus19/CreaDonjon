import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { npcAttacks } from "@/src/core/rules/npcRolls";
import type { CombatParticipantRow, CombatRow } from "@/src/server/repos/combats";

/**
 * V4-65 (esquisse A) — l'attaque d'opportunité à la table : l'offre posée sur
 * la ligne de qui peut frapper quand un jeton sort de son allonge, puis la
 * réponse (le serveur lance, la réaction se date, l'offre tombe). Base simulée.
 */

// V4-124 : les états du ruleset, sans base : ceux du SRD.
vi.mock("@/src/server/services/definitionsDEtats", async () => {
  const { SRD_CONDITION_EFFECTS } = await import("@/src/core/rules/etats");
  return { definitionsDEtatsDeLaCampagne: async () => SRD_CONDITION_EFFECTS, definitionsDEtatsDuRuleset: async () => SRD_CONDITION_EFFECTS };
});
vi.mock("server-only", () => ({}));
// V4-173 : Cauchemar de la horde, lu sur la fiche du PJ qui part ; aucun ici.
vi.mock("@/src/server/services/rodeurEnCombat", () => ({ cauchemarDeLaHorde: async () => false }));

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
let dejaPrise = false;
const effets: unknown[] = [];
const journal: { note: string }[] = [];
let naturel = 15;
const combat = { id: "c", campaign_id: "camp", status: "running", round: 2, turn_index: 0, session_id: "s" } as unknown as CombatRow;

vi.mock("@/src/server/repos/combats", () => ({
  getCombatById: async () => combat,
  listCombatParticipants: async () => lignes,
  listPlayerCombatViewRows: async () => vueJoueuse,
  updateCombatParticipant: async (_s: unknown, id: string, patch: { turnUsage: unknown }) => {
    ecritures.push({ id, turnUsage: patch.turnUsage });
    return {};
  },
}));
vi.mock("@/src/server/repos/campaigns", () => ({
  listCampaignCharacters: async () => [{ entity_id: "kaelis", is_pc: true, user_id: "joueuse" }],
  getClaimedCharacterEntityId: async () => "kaelis",
}));
vi.mock("@/src/server/repos/blocks", () => ({ listBlocksByTypeForEntities: async (_s: unknown, ids: string[]) => ids.filter((i) => i === "gob").map((entity_id) => ({ entity_id, data: GOBELIN })) }));
vi.mock("@/src/server/services/combats", () => ({
  orderParticipants: (l: CombatParticipantRow[]) => l,
  checkCombatAccess: async () => (estMj ? "ok" : "forbidden"),
  getParticipantCharacteristics: async (_s: unknown, p: { participant: { summoned_by: string | null } }) => (p.participant.summoned_by ? { kind: "monster", statBlock: { speed: {} }, actions: { actions: [] } } : { kind: "none" }),
  journalCombatEvent: async (_s: unknown, _c: unknown, e: { note: string }) => {
    journal.push(e);
  },
}));
vi.mock("@/src/server/services/engineSigning", () => ({
  readCombatParticipantsSigned: async () => lignes,
  applySignedEngineChange: async (_s: unknown, p: { changes: unknown[] }) => {
    // V4-169 : une autre réponse a pris l'offre avant (la base refuse l'écriture conditionnelle).
    if (dejaPrise) throw new Error("Changement du moteur refusé : offre déjà prise");
    signes.push(...p.changes);
  },
}));
const desRecus: unknown[] = [];
vi.mock("@/src/server/services/jetDuPjEnReaction", () => ({ jetAuPassageDuPj: async (_s: unknown, p: { tableDice?: unknown }) => (desRecus.push(p.tableDice), { phrase: "Kaëlis frappe le gobelin au passage (attaque d'opportunité) avec Épée longue : 17 (dé : 12) contre CA 15 — touché. Dégâts : 8.", degats: 8 }) }));
vi.mock("@/src/server/services/targetedRoll", () => ({
  applyResolvedEffects: async (_s: unknown, p: { effects: unknown[] }) => {
    effets.push(...p.effects);
    return { changes: [] };
  },
}));
let fenetre: { kind: "window"; windowId: string } | { kind: "continue"; roll: Record<string, unknown>; automatic: unknown[] } | null = null;
const fenetresOuvertes: Record<string, unknown>[] = [];
vi.mock("@/src/server/services/rollWindows", () => ({
  gatherReactors: async () => ({ candidates: [] }),
  interveneOnRoll: async (_s: unknown, p: Record<string, unknown>) => {
    fenetresOuvertes.push(p);
    return fenetre ?? { kind: "continue", roll: p.roll, automatic: [] };
  },
}));
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: (n: number) => Math.min(naturel, n) - 1 } }));

let convoque: { attaques: unknown[] } | null = null;
vi.mock("@/src/server/services/pouvoirsDuConvoqueTable", () => ({ lireLeConvoque: async () => convoque }));

const { proposerOpportunitesALaTable, repondreOpportuniteALaTable, reprendreOpportuniteTable } = await import("./opportunitesTable");
const supabase = {} as SupabaseClient<Database>;

const kaelis = (p: Partial<CombatParticipantRow> = {}) => ligne({ id: "lk", entity_id: "kaelis", label: "Kaëlis", is_ally: true, ac: 16, pos_x: 5, pos_y: 5, ...p });
const gobelin = (p: Partial<CombatParticipantRow> = {}) => ligne({ id: "lg", entity_id: "gob", label: "le gobelin", pos_x: 6, pos_y: 5, ...p });

beforeEach(() => {
  lignes = [kaelis(), gobelin()];
  estMj = true;
  convoque = null;
  vueJoueuse = [{ id: "lk", side: "ally", entity_id: "kaelis", mine: false }];
  ecritures.length = 0;
  signes.length = 0;
  dejaPrise = false;
  effets.length = 0;
  journal.length = 0;
  naturel = 15;
  fenetre = null;
  fenetresOuvertes.length = 0;
});

describe("V4-65 (table) — l'offre posée au déplacement d'un jeton", () => {
  it("le MJ éloigne le gobelin de Kaëlis : l'offre va sur la ligne de Kaëlis, datée du tour", async () => {
    const notes = await proposerOpportunitesALaTable(supabase, { campaignId: "camp", combat, moverId: "lg", avant: { x: 6, y: 5 }, apres: { x: 12, y: 5 }, callerIsGm: true });
    expect(notes).toEqual(["le gobelin quitte l'allonge de Kaëlis : attaque d'opportunité possible."]);
    expect(ecritures).toEqual([{ id: "lk", turnUsage: { reaction_at: null, once: { "opportunite:lg": "2:0" } } }]);
  });

  it("une joueuse éloigne Kaëlis du gobelin : l'offre va sur la ligne du gobelin, par un changement signé", async () => {
    await proposerOpportunitesALaTable(supabase, { campaignId: "camp", combat, moverId: "lk", avant: { x: 5, y: 5 }, apres: { x: 1, y: 5 }, callerIsGm: false });
    expect(ecritures).toEqual([]);
    expect(signes).toEqual([{ kind: "turn_usage", id: "lg", turn_usage: { reaction_at: null, once: { "opportunite:lk": "2:0" } } }]);
  });

  it("V4-258 : une créature convoquée, dont la fiche est en formules, reçoit l'offre d'après les nombres de son maître", async () => {
    const totem = gobelin({ id: "lt", source_kind: "statblock", entity_id: null, rule_key: "totem", label: "le totem", summoned_by: "ln" });
    lignes = [kaelis(), totem];
    const pas = { campaignId: "camp", combat, moverId: "lk", avant: { x: 5, y: 5 }, apres: { x: 1, y: 5 }, callerIsGm: true };
    expect(await proposerOpportunitesALaTable(supabase, pas)).toEqual([]);
    convoque = { attaques: npcAttacks(GOBELIN.actions) };
    expect(await proposerOpportunitesALaTable(supabase, pas)).toHaveLength(1);
    expect(ecritures.map((e) => e.id)).toEqual(["lt"]);
  });

  it("traverser l'allonge du gobelin sans s'y arrêter : l'offre est posée aussi", async () => {
    lignes = [kaelis({ pos_x: 3, pos_y: 4.5 }), gobelin()];
    await proposerOpportunitesALaTable(supabase, { campaignId: "camp", combat, moverId: "lk", avant: { x: 3, y: 4.5 }, apres: { x: 10, y: 4.5 }, callerIsGm: true });
    expect(ecritures).toEqual([{ id: "lg", turnUsage: { reaction_at: null, once: { "opportunite:lk": "2:0" } } }]);
  });

  it("rien si le pas reste dans l'allonge, si sa réaction est prise, ou s'il est à terre", async () => {
    expect(await proposerOpportunitesALaTable(supabase, { campaignId: "camp", combat, moverId: "lg", avant: { x: 6, y: 5 }, apres: { x: 6, y: 6 }, callerIsGm: true })).toEqual([]);
    lignes = [kaelis({ turn_usage: { reaction_at: "2:1", once: {} } }), gobelin()];
    expect(await proposerOpportunitesALaTable(supabase, { campaignId: "camp", combat, moverId: "lg", avant: { x: 6, y: 5 }, apres: { x: 12, y: 5 }, callerIsGm: true })).toEqual([]);
    lignes = [kaelis({ hp_current: 0 }), gobelin()];
    expect(await proposerOpportunitesALaTable(supabase, { campaignId: "camp", combat, moverId: "lg", avant: { x: 6, y: 5 }, apres: { x: 12, y: 5 }, callerIsGm: true })).toEqual([]);
    expect(ecritures).toEqual([]);
  });

  it("désengagé pendant son tour (V4-66) : personne ne frappe", async () => {
    lignes = [gobelin({ turn_usage: { reaction_at: null, once: {}, budget: { at: "2:0", action: 0, bonus: 1, attacks: 0, extraNotMagic: 0, disengaged: true } } }), kaelis()];
    expect(await proposerOpportunitesALaTable(supabase, { campaignId: "camp", combat, moverId: "lg", avant: { x: 6, y: 5 }, apres: { x: 12, y: 5 }, callerIsGm: true })).toEqual([]);
  });
});

describe("V4-65 (table) — la réponse", () => {
  const offert = (p: Partial<CombatParticipantRow> = {}) => ({ reaction_at: null, once: { "opportunite:lk": "2:0" }, ...p });

  it("le MJ fait frapper le gobelin : le serveur lance, la réaction se date, l'offre tombe, les dégâts passent au cœur commun", async () => {
    lignes = [kaelis(), gobelin({ turn_usage: offert() })];
    const r = await repondreOpportuniteALaTable(supabase, { campaignId: "camp", combatId: "c", userId: "mj", reactorId: "lg", moverId: "lk", frapper: true, locale: "fr" });
    expect(r).toEqual({ ok: true, faits: ["le gobelin frappe Kaëlis au passage (attaque d'opportunité) avec Cimeterre : 19 (dé : 15) contre CA 16 — touché. Dégâts : 8 tranchants."] });
    // V4-169 : l'offre se prend par l'écriture conditionnelle, le MJ compris.
    expect(signes).toEqual([{ kind: "turn_usage", id: "lg", turn_usage: { reaction_at: "2:0", once: {} }, expect_once: "opportunite:lk" }]);
    expect(effets).toEqual([{ action: "deal_damage", who: "participant:lk", amount: 8 }]);
    expect(journal).toHaveLength(1);
  });

  it("la joueuse fait frapper Kaëlis : son arme, des écritures signées", async () => {
    estMj = false;
    lignes = [kaelis({ turn_usage: { reaction_at: null, once: { "opportunite:lg": "2:0" } } }), gobelin()];
    const r = await repondreOpportuniteALaTable(supabase, { campaignId: "camp", combatId: "c", userId: "joueuse", reactorId: "lk", moverId: "lg", frapper: true, locale: "fr" });
    expect(r.ok && r.faits[0]).toMatch(/^Kaëlis frappe le gobelin au passage/);
    expect(signes).toEqual([{ kind: "turn_usage", id: "lk", turn_usage: { reaction_at: "2:0", once: {} }, expect_once: "opportunite:lg" }]);
    expect(effets).toEqual([{ action: "deal_damage", who: "participant:lg", amount: 8 }]);
  });

  it("V4-162 : le MJ répond pour la joueuse avec le dé de la table : le dé passe au jet, le journal le dit", async () => {
    lignes = [kaelis({ turn_usage: { reaction_at: null, once: { "opportunite:lg": "2:0" } } }), gobelin()];
    desRecus.length = 0;
    const r = await repondreOpportuniteALaTable(supabase, { campaignId: "camp", combatId: "c", userId: "mj", reactorId: "lk", moverId: "lg", frapper: true, locale: "fr", tableDice: [{ faces: 20, value: 12 }] });
    expect(desRecus).toEqual([[{ faces: 20, value: 12 }]]);
    expect(r.ok && r.faits.at(-1)).toBe("Réponse saisie par le MJ.");
  });

  it("laisser partir : l'offre tombe, la réaction reste", async () => {
    lignes = [kaelis(), gobelin({ turn_usage: offert() })];
    const r = await repondreOpportuniteALaTable(supabase, { campaignId: "camp", combatId: "c", userId: "mj", reactorId: "lg", moverId: "lk", frapper: false, locale: "fr" });
    expect(r).toEqual({ ok: true, faits: ["le gobelin laisse partir Kaëlis."] });
    expect(signes).toEqual([{ kind: "turn_usage", id: "lg", turn_usage: { reaction_at: null, once: {} }, expect_once: "opportunite:lk" }]);
    expect(effets).toEqual([]);
  });

  it("V4-169 : la joueuse et le MJ au même instant : la seconde réponse est refusée avant tout jet", async () => {
    lignes = [kaelis({ turn_usage: { reaction_at: null, once: { "opportunite:lg": "2:0" } } }), gobelin()];
    dejaPrise = true;
    desRecus.length = 0;
    const r = await repondreOpportuniteALaTable(supabase, { campaignId: "camp", combatId: "c", userId: "mj", reactorId: "lk", moverId: "lg", frapper: true, locale: "fr" });
    expect(r).toEqual({ ok: false, reason: "plus_en_attente" });
    expect(desRecus).toEqual([]);
    expect(effets).toEqual([]);
    expect(journal).toEqual([]);
  });

  it("refus : une joueuse pour un monstre, une offre d'un autre tour", async () => {
    estMj = false;
    lignes = [kaelis(), gobelin({ turn_usage: offert() })];
    vueJoueuse = [{ id: "lg", side: "enemy", entity_id: null, mine: false }];
    expect(await repondreOpportuniteALaTable(supabase, { campaignId: "camp", combatId: "c", userId: "joueuse", reactorId: "lg", moverId: "lk", frapper: true, locale: "fr" })).toEqual({ ok: false, reason: "forbidden" });
    estMj = true;
    lignes = [kaelis(), gobelin({ turn_usage: { reaction_at: null, once: { "opportunite:lk": "1:3" } } })];
    expect(await repondreOpportuniteALaTable(supabase, { campaignId: "camp", combatId: "c", userId: "mj", reactorId: "lg", moverId: "lk", frapper: true, locale: "fr" })).toEqual({ ok: false, reason: "plus_en_attente" });
  });
});

describe("V4-65 (table) — Bouclier contre l'attaque d'opportunité d'un monstre", () => {
  const offert = { reaction_at: null, once: { "opportunite:lk": "2:0" } };

  it("le coup touche Kaëlis : la fenêtre de réaction s'ouvre, rien n'est infligé, la réaction du gobelin est prise", async () => {
    lignes = [kaelis(), gobelin({ turn_usage: offert })];
    fenetre = { kind: "window", windowId: "w1" };
    const r = await repondreOpportuniteALaTable(supabase, { campaignId: "camp", combatId: "c", userId: "mj", reactorId: "lg", moverId: "lk", frapper: true, locale: "fr" });
    expect(r).toEqual({ ok: true, faits: ["le gobelin frappe Kaëlis au passage (attaque d'opportunité) avec Cimeterre : 19 (dé : 15) contre CA 16 : le coup attend la réaction de Kaëlis."] });
    expect(fenetresOuvertes[0]).toMatchObject({ origin: "table_opportunity", roll: { roller: "participant:lg", target: "kaelis", total: 19, ac: 16 }, resume: { attaquantId: "lg", partantId: "lk", degats: 8 } });
    expect(effets).toEqual([]);
    expect(signes).toEqual([{ kind: "turn_usage", id: "lg", turn_usage: { reaction_at: "2:0", once: {} }, expect_once: "opportunite:lk" }]);
  });

  it("une réaction automatique fait rater le coup : rien d'infligé", async () => {
    lignes = [kaelis(), gobelin({ turn_usage: offert })];
    fenetre = { kind: "continue", roll: { kind: "attack", natural: 15, total: 19, critRange: 20, ac: 16, acBonus: 5, dc: null }, automatic: [] };
    const r = await repondreOpportuniteALaTable(supabase, { campaignId: "camp", combatId: "c", userId: "mj", reactorId: "lg", moverId: "lk", frapper: true, locale: "fr" });
    expect(r.ok && r.faits[0]).toMatch(/— raté\.$/);
    expect(effets).toEqual([]);
  });

  it("la reprise : Bouclier fait rater, ou le coup porte ses dégâts", async () => {
    lignes = [kaelis(), gobelin()];
    const reprise = { campaignId: "camp", combatId: "c", attaquantId: "lg", partantId: "lk", degats: 8, types: "tranchants", critique: false, phrase: "le gobelin frappe Kaëlis au passage (attaque d'opportunité) avec Cimeterre : 19 (dé : 15) contre CA 16" };
    expect(await reprendreOpportuniteTable(supabase, { callerId: "mj", touche: false, reprise })).toEqual([`${reprise.phrase} — raté.`]);
    expect(effets).toEqual([]);
    expect(await reprendreOpportuniteTable(supabase, { callerId: "mj", touche: true, reprise })).toEqual([`${reprise.phrase} — touché. Dégâts : 8 tranchants.`]);
    expect(effets).toEqual([{ action: "deal_damage", who: "participant:lk", amount: 8 }]);
  });
});
