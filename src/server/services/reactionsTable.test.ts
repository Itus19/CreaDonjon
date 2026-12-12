import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { CombatParticipantRow, CombatRow } from "@/src/server/repos/combats";

/**
 * V4-109 (esquisse A, choix de l'auteur) — à la table, le sort d'un personnage
 * attend le MJ quand un monstre peut le contrer : l'offre sous la ligne du
 * monstre, le sort suspendu sur celle du lanceur ; puis la réponse du MJ
 * (dissipé, ou rejoué tel qu'il a été demandé). Base simulée.
 */

vi.mock("server-only", () => ({}));

const ligne = (p: Partial<CombatParticipantRow> & { id: string }): CombatParticipantRow =>
  ({
    combat_id: "c", source_kind: "entity", entity_id: null, rule_key: null, label: p.id, initiative: 10, ac: 12, hp_max: 10, hp_current: 10, temp_hp: 0,
    conditions: [], concentration: null, resources_used: {}, turn_usage: { reaction_at: null, once: {} }, is_ally: false, display_order: 0, created_at: "",
    pos_x: null, pos_y: null, hidden_from_players: false, stealth_total: null, form: null, summoned_by: null, controlled_by: null, source_rule_key: null,
    ...p,
  }) as CombatParticipantRow;

const KAELIS = "11111111-1111-4111-8111-111111111111";
const CIBLE = "22222222-2222-4222-8222-222222222222";
let lignes: CombatParticipantRow[] = [];
const ecritures = new Map<string, unknown>();
const combat = { id: "c", campaign_id: "camp", status: "running", round: 2, turn_index: 0 } as unknown as CombatRow;
let annule = true;
const rejoues: unknown[] = [];
const contres: string[] = [];

vi.mock("@/src/server/repos/combats", () => ({
  getCombatById: async () => combat,
  listCombatParticipants: async () => lignes,
  listPlayerCombatViewRows: async () => [],
  updateCombatParticipant: async (_s: unknown, id: string, patch: { turnUsage: unknown }) => {
    ecritures.set(id, patch.turnUsage);
    lignes = lignes.map((l) => (l.id === id ? { ...l, turn_usage: patch.turnUsage as CombatParticipantRow["turn_usage"] } : l));
    return {};
  },
}));
vi.mock("@/src/server/repos/campaigns", () => ({ getClaimedCharacterEntityId: async () => KAELIS }));
vi.mock("@/src/server/services/combats", () => ({ checkCombatAccess: async () => "ok", journalCombatEvent: async () => undefined }));
/** V4-169 : les comptes pris par l'écriture conditionnelle ; `dejaPrise` : une autre réponse a pris l'offre avant. */
const signes: unknown[] = [];
let dejaPrise = false;
vi.mock("@/src/server/services/engineSigning", () => ({
  readCombatParticipantsSigned: async () => lignes,
  applySignedEngineChange: async (_s: unknown, p: { changes: unknown[] }) => {
    if (dejaPrise) throw new Error("Changement du moteur refusé : offre déjà prise");
    signes.push(...p.changes);
  },
}));
vi.mock("@/src/server/services/reponseSaisieParLeMj", () => ({ reponseDUnePersonne: async () => false }));
vi.mock("@/src/server/services/contresortPnj", () => ({
  composantesDuSort: async () => ["V", "S"],
  contreursPossibles: async () => ({ combat, contreurs: lignes.filter((l) => l.id === "mage").map((l) => ({ ligne: l, dd: 15, usages: null, deja: 0, utilises: {} })) }),
  jouerContresort: async (_s: unknown, c: { ligne: CombatParticipantRow }) => {
    contres.push(c.ligne.id);
    return { annule, faits: [annule ? "La mage contre : le sort se dissipe." : "La mage contre : le sort passe."] };
  },
}));
vi.mock("@/src/server/services/characterActions", () => ({
  resolveCharacterActionContext: async () => ({ entityId: KAELIS, rulesetId: "r", sheet: { savingThrows: { con: { mod: 2 } }, features: [] } }),
}));
vi.mock("@/src/server/services/referenceChips", () => ({ resolveRuleNames: async () => new Map([["fireball", "Boule de feu"]]) }));
vi.mock("@/src/server/services/targetedRoll", () => ({
  applyResolvedEffects: async () => ({ changes: [] }),
  resolveTargetedRoll: async (_s: unknown, p: unknown) => {
    rejoues.push(p);
    return { ok: true, facts: ["Kaëlis lance Boule de feu."], changes: [] };
  },
}));
const jets: unknown[] = [];
vi.mock("@/src/server/services/jetDuPjEnReaction", () => ({ jetAuPassageDuPj: async (_s: unknown, p: unknown) => (jets.push(p), { phrase: "Kaëlis frappe l'orc : 18 — touché. Dégâts : 7.", degats: 0 }) }));
vi.mock("@/src/server/services/reactionsDuPj", () => ({ reactionsDuPj: async () => [] }));

const { suspendrePourContresort } = await import("./reactionsTableOffre");
const { repondreReactionALaTable } = await import("./reactionsTable");
const supabase = {} as SupabaseClient<Database>;
const input = { kind: "spell_save", actor: { kind: "character", entityId: KAELIS }, action: { kind: "spell", spellKey: "fireball", slotLevel: 3 }, targetId: CIBLE, advantage: "normal", critical: false, secret: false };

async function suspendre() {
  return suspendrePourContresort(supabase, {
    campaignId: "camp", combatId: "c", casterEntityId: KAELIS, casterLabel: "Kaëlis", spellLabel: "Boule de feu", rulesetId: "r", spellKey: "fireball", niveau: 3,
    lignes: null, callerIsGm: true, input, locale: "fr",
  });
}
const repondre = (contrer: boolean) =>
  repondreReactionALaTable(supabase, { campaignId: "camp", combatId: "c", userId: "mj", reactorId: "mage", sourceId: "pj", regle: "counterspell", reagir: contrer, locale: "fr" });

beforeEach(() => {
  lignes = [ligne({ id: "pj", entity_id: KAELIS, is_ally: true }), ligne({ id: "mage", source_kind: "statblock", rule_key: "mage" })];
  ecritures.clear();
  rejoues.length = 0;
  contres.length = 0;
  annule = true;
});

describe("V4-109 — Contresort à la table : le sort attend le MJ", () => {
  it("le sort ne part pas : l'offre sous la ligne du monstre, la demande sur celle du lanceur", async () => {
    expect(await suspendre()).toEqual(["Kaëlis commence à lancer Boule de feu : mage peut le contrer (Contresort). Le sort attend la réponse du MJ."]);
    expect((ecritures.get("mage") as { once: Record<string, string> }).once).toEqual({ "reaction:counterspell:pj": "2:0" });
    expect(Object.keys((ecritures.get("pj") as { once: Record<string, string> }).once)).toEqual(["sort_en_attente"]);
  });
  it("« Contrer », sauvegarde ratée : le sort se dissipe, rien n'est rejoué, tout est retiré", async () => {
    await suspendre();
    const r = await repondre(true);
    expect(r).toEqual({ ok: true, faits: ["La mage contre : le sort se dissipe."] });
    expect(contres).toEqual(["mage"]);
    expect(rejoues).toEqual([]);
    expect((ecritures.get("mage") as { once: Record<string, string> }).once).toEqual({});
    expect((ecritures.get("pj") as { once: Record<string, string> }).once).toEqual({});
  });
  it("« Contrer », sauvegarde réussie : le sort part tel qu'il a été demandé, sans se suspendre à nouveau", async () => {
    annule = false;
    await suspendre();
    const r = await repondre(true);
    expect(r.ok && r.faits).toEqual(["La mage contre : le sort passe.", "Kaëlis lance Boule de feu."]);
    expect(rejoues).toEqual([expect.objectContaining({ input, callerIsGm: true, contresortTranche: true })]);
  });
  it("« Pas cette fois » : le sort part", async () => {
    await suspendre();
    const r = await repondre(false);
    expect(r.ok && r.faits).toEqual(["mage laisse passer le sort de pj.", "Kaëlis lance Boule de feu."]);
    expect(contres).toEqual([]);
  });
  it("une offre déjà tranchée ne rejoue rien", async () => {
    await suspendre();
    await repondre(false);
    expect(await repondre(false)).toEqual({ ok: false, reason: "plus_en_attente" });
    expect(rejoues).toHaveLength(1);
  });
});

describe("V4-169 — une seule réponse à une offre de Représailles", () => {
  const offerte = () => [ligne({ id: "pj", entity_id: KAELIS, is_ally: true, turn_usage: { reaction_at: null, once: { "reaction:berserker-retaliation:orc": "2:0" } } }), ligne({ id: "orc" })];
  const rendre = () => repondreReactionALaTable(supabase, { campaignId: "camp", combatId: "c", userId: "mj", reactorId: "pj", sourceId: "orc", regle: "berserker-retaliation", reagir: true, locale: "fr" });
  beforeEach(() => {
    signes.length = 0;
    jets.length = 0;
    dejaPrise = false;
  });

  it("la première réponse prend l'offre avant le jet : réaction datée, offre retirée, sous condition", async () => {
    lignes = offerte();
    const r = await rendre();
    expect(r.ok).toBe(true);
    expect(signes).toEqual([{ kind: "turn_usage", id: "pj", turn_usage: { reaction_at: "2:0", once: {} }, expect_once: "reaction:berserker-retaliation:orc" }]);
    expect(jets).toHaveLength(1);
  });

  it("la seconde (la joueuse et le MJ au même instant) est refusée, sans jet", async () => {
    lignes = offerte();
    dejaPrise = true;
    expect(await rendre()).toEqual({ ok: false, reason: "plus_en_attente" });
    expect(jets).toEqual([]);
  });
});
