import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { CombatParticipantRow, CombatRow } from "@/src/server/repos/combats";
import type { ResolvedEffect } from "@/src/core/rules/triggers";

/**
 * V4-127 — à la table, le MJ fait lancer à un PNJ du wiki son Souffle (recharge 5-6) ou un sort de son
 * incantation ; un personnage qui a Contresort reçoit l'offre et le sort attend. Base simulée.
 */

vi.mock("server-only", () => ({}));

const ligne = (p: Partial<CombatParticipantRow> & { id: string }): CombatParticipantRow =>
  ({
    combat_id: "c", source_kind: "entity", entity_id: null, rule_key: null, label: p.id, initiative: 10, ac: 12, hp_max: 30, hp_current: 30, temp_hp: 0,
    conditions: [], concentration: null, resources_used: {}, turn_usage: { reaction_at: null, once: {} }, is_ally: false, display_order: 0, created_at: "",
    pos_x: null, pos_y: null, hidden_from_players: false, stealth_total: null, form: null, summoned_by: null, controlled_by: null, source_rule_key: null,
    ...p,
  }) as CombatParticipantRow;

const DRAGONNE = {
  __v: 1, size: "Large", creature_type: "dragon", ac: { value: 17 }, hp: { value: 120 }, legendary_actions: [], reactions: [], traits: [],
  abilities: { str: 19, dex: 10, con: 17, int: 14, wis: 11, cha: 15 }, speed: "40 ft.",
  actions: [
    { name: "Fire Breath (Recharge 5–6)", text: "Dexterity Saving Throw: DC 17, each creature in a 30-foot Cone. Failure: 56 (16d6) Fire damage. Success: Half damage." },
    { name: "Spellcasting", text: "The dragon casts one of the following spells, using Charisma as the spellcasting ability (spell save DC 15): 1/Day Each: Fireball" },
  ],
};

let lignes: CombatParticipantRow[] = [];
const combat = { id: "c", campaign_id: "camp", status: "running", round: 2, turn_index: 0, session_id: null } as unknown as CombatRow;
const ecrits: { id: string; turnUsage?: unknown }[] = [];
const patchs: { participantId: string; patch: Record<string, unknown> }[] = [];
const effets: ResolvedEffect[][] = [];
let contreurs: { regle: string; label: string; activation: { event_operations: { op: string }[] } }[] = [];
let annule = false;

vi.mock("@/src/server/repos/combats", () => ({
  getCombatById: async () => combat,
  listCombatParticipants: async () => lignes,
  updateCombatParticipant: async (_s: unknown, id: string, patch: { turnUsage?: unknown }) => {
    ecrits.push({ id, ...patch });
    return {};
  },
}));
vi.mock("@/src/server/repos/blocks", () => ({ listBlocksByTypeForEntities: async (_s: unknown, ids: string[]) => (ids.includes("dragonne") ? [{ entity_id: "dragonne", data: DRAGONNE }] : []) }));
vi.mock("@/src/server/repos/campaigns", () => ({ getCampaignById: async () => ({ id: "camp", world_id: "w" }), listCampaignCharacters: async () => [{ entity_id: "kaelis", is_pc: true }] }));
vi.mock("@/src/server/services/combats", () => ({
  checkCombatAccess: async () => "ok",
  getParticipantCharacteristics: async () => ({ kind: "none" }),
  journalCombatEvent: async () => undefined,
  patchCombatParticipant: async (_s: unknown, p: { participantId: string; patch: Record<string, unknown> }) => {
    patchs.push(p);
    return null;
  },
}));
vi.mock("@/src/server/services/characterActions", () => ({ resolveCharacterActionContext: async () => ({ entityId: "kaelis" }) }));
vi.mock("@/src/server/services/reactionsDuPj", () => ({ reactionsDuPj: async () => contreurs }));
vi.mock("@/src/server/services/contresortDuPj", () => ({ contrerLeSortDUnPnj: async () => ({ annule, faits: [annule ? "Le sort se dissipe." : "Le sort passe."] }) }));
vi.mock("@/src/server/services/targetedRoll", () => ({
  applyResolvedEffects: async (_s: unknown, p: { effects: ResolvedEffect[] }) => {
    effets.push(p.effects);
    return { changes: [] };
  },
  targetDamageDefenses: async () => undefined,
  targetSaveBonus: async () => ({ bonus: 0, hint: null, dice: [] }),
}));
vi.mock("@/src/server/services/npcSpellCasting", () => ({
  chargerSortsDesPnj: async () =>
    new Map([["fireball", { key: "fireball", nom: "Boule de feu", niveau: 3, genre: "save", sauvegarde: { caracteristique: "dex", surReussite: "half" }, typeDegats: "fire", impose: false, effets: undefined, scaling: undefined, zone: null, composantes: ["V", "S", "M"] }]]),
  resoudreSortDePnj: (p: { cibles: { id: string }[] }) => ({ faits: ["La dragonne lance Boule de feu."], degats: new Map(p.cibles.map((c) => [c.id, 20])), niveau: 3 }),
}));

const { lancerPourUnMonstre, repondreContresortDuPj, SORT_DE_MONSTRE_EN_ATTENTE } = await import("./monstresALaTable");
const supabase = {} as SupabaseClient<Database>;
const base = { campaignId: "camp", combatId: "c", userId: "mj", acteurId: "dragonne", locale: "fr" as const };

beforeEach(() => {
  lignes = [ligne({ id: "dragonne", entity_id: "dragonne" }), ligne({ id: "pj", entity_id: "kaelis", is_ally: true }), ligne({ id: "garde", is_ally: true, source_kind: "manual" as CombatParticipantRow["source_kind"] })];
  ecrits.length = 0;
  patchs.length = 0;
  effets.length = 0;
  contreurs = [];
  annule = false;
});

describe("V4-127 — un monstre lance par le moteur, à la table", () => {
  it("le Souffle : une sauvegarde par cible, les dégâts de feu appliqués, la recharge dépensée", async () => {
    const r = await lancerPourUnMonstre(supabase, { ...base, quoi: { kind: "sauvegarde", nom: "Fire Breath (Recharge 5–6)" }, cibleIds: ["pj", "garde"] });
    expect(r.ok).toBe(true);
    const appliques = effets.flat().filter((e) => e.action === "deal_damage");
    expect(appliques.map((e) => e.who).sort()).toEqual(["participant:garde", "participant:pj"]);
    expect(appliques.every((e) => e.action === "deal_damage" && e.damage_type === "fire" && e.amount > 0)).toBe(true);
    expect(patchs[0]).toMatchObject({ participantId: "dragonne", patch: { resourcesUsed: { "fire-breath": 1 } } });
  });

  it("le Souffle pas rechargé : refusé", async () => {
    lignes[0] = ligne({ id: "dragonne", entity_id: "dragonne", resources_used: { "fire-breath": 1 } });
    const r = await lancerPourUnMonstre(supabase, { ...base, quoi: { kind: "sauvegarde", nom: "Fire Breath (Recharge 5–6)" }, cibleIds: ["pj"] });
    expect(r).toEqual({ ok: false, reason: "plus_d_usage" });
  });

  it("un sort sans Contresort en face : dégâts appliqués, l'usage du jour décompté", async () => {
    const r = await lancerPourUnMonstre(supabase, { ...base, quoi: { kind: "sort", cle: "fireball" }, cibleIds: ["pj"] });
    expect(r).toMatchObject({ ok: true, enAttente: false });
    expect(effets.flat()).toEqual([{ action: "deal_damage", who: "participant:pj", amount: 20, damage_type: "fire" }]);
    expect(patchs[0]?.patch).toEqual({ resourcesUsed: { "spell:fireball": 1 } });
  });

  it("le personnage a Contresort : l'offre sous sa ligne, le sort attend, rien n'est appliqué ni dépensé", async () => {
    contreurs = [{ regle: "counterspell", label: "Contresort", activation: { event_operations: [{ op: "cancel" }] } }];
    const r = await lancerPourUnMonstre(supabase, { ...base, quoi: { kind: "sort", cle: "fireball" }, cibleIds: ["pj"] });
    expect(r).toMatchObject({ ok: true, enAttente: true });
    expect(effets).toEqual([]);
    expect(patchs).toEqual([]);
    const surPj = ecrits.find((e) => e.id === "pj")?.turnUsage as { once: Record<string, string> };
    expect(surPj.once["reaction:counterspell:dragonne"]).toBe("2:0");
    const surDragonne = ecrits.find((e) => e.id === "dragonne")?.turnUsage as { once: Record<string, string> };
    expect(JSON.parse(surDragonne.once[SORT_DE_MONSTRE_EN_ATTENTE]!)).toMatchObject({ quoi: { kind: "sort", cle: "fireball" }, cibleIds: ["pj"] });
  });

  it("contré et la sauvegarde ratée : le sort se dissipe, sans dégâts ni usage", async () => {
    contreurs = [{ regle: "counterspell", label: "Contresort", activation: { event_operations: [{ op: "cancel" }] } }];
    annule = true;
    const attente = JSON.stringify({ stamp: "2:0", quoi: { kind: "sort", cle: "fireball" }, cibleIds: ["pj"] });
    lignes[0] = ligne({ id: "dragonne", entity_id: "dragonne", turn_usage: { reaction_at: null, once: { [SORT_DE_MONSTRE_EN_ATTENTE]: attente } } });
    lignes[1] = ligne({ id: "pj", entity_id: "kaelis", is_ally: true, turn_usage: { reaction_at: null, once: { "reaction:counterspell:dragonne": "2:0" } } });
    const r = await repondreContresortDuPj(supabase, { campaignId: "camp", combat, lignes, reacteur: lignes[1]!, lanceur: lignes[0]!, userId: "mj", contrer: true, locale: "fr" });
    expect(r).toEqual({ ok: true, faits: ["Le sort se dissipe."] });
    expect(effets).toEqual([]);
    expect(patchs).toEqual([]);
  });

  it("laissé passer : le sort part tel quel, sans se suspendre de nouveau", async () => {
    contreurs = [{ regle: "counterspell", label: "Contresort", activation: { event_operations: [{ op: "cancel" }] } }];
    const attente = JSON.stringify({ stamp: "2:0", quoi: { kind: "sort", cle: "fireball" }, cibleIds: ["pj"] });
    lignes[0] = ligne({ id: "dragonne", entity_id: "dragonne", turn_usage: { reaction_at: null, once: { [SORT_DE_MONSTRE_EN_ATTENTE]: attente } } });
    const r = await repondreContresortDuPj(supabase, { campaignId: "camp", combat, lignes, reacteur: lignes[1]!, lanceur: lignes[0]!, userId: "mj", contrer: false, locale: "fr" });
    expect(r.ok).toBe(true);
    expect(effets.flat()).toEqual([{ action: "deal_damage", who: "participant:pj", amount: 20, damage_type: "fire" }]);
    expect(patchs[0]?.patch).toEqual({ resourcesUsed: { "spell:fireball": 1 } });
  });
});
