import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { CombatParticipantRow, CombatRow } from "@/src/server/repos/combats";
import type { ResolvedEffect } from "@/src/core/rules/triggers";
import { passifsDuConvoque } from "@/src/core/rules/pouvoirsDuConvoque";
import { zDurableEffect } from "@/src/core/schemas/rule-blocks/effectVocabulary";

/** V4-258 — les pouvoirs d'une créature convoquée à la table : base simulée, fiche inventée, le dé fait toujours 10. */

let lignes: CombatParticipantRow[] = [];
let effetsEnJeu: unknown[] = [];
let fiche: unknown = null;
const ecrits: { effets: ResolvedEffect[]; usages: Record<string, unknown>[]; offres: Record<string, unknown>[]; journal: string[] } = { effets: [], usages: [], offres: [], journal: [] };

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/combats", () => ({
  getCombatById: async () => ({ id: "c1", campaign_id: "camp", status: "running", round: 2, turn_index: 0 }),
  listCombatParticipants: async () => lignes,
  listPlayerCombatViewRows: async () => [],
  updateCombatParticipant: async (_s: unknown, _id: string, patch: Record<string, unknown>) => void ecrits.offres.push(patch),
}));
vi.mock("@/src/server/repos/campaigns", () => ({ getClaimedCharacterEntityId: async () => null, listCampaignCharacters: async () => [{ is_pc: true, entity_id: "pj" }] }));
vi.mock("@/src/server/services/combats", () => ({
  checkCombatAccess: async () => "ok",
  getParticipantCharacteristics: async () => fiche,
  journalCombatEvent: async (_s: unknown, _c: unknown, p: { note: string }) => void ecrits.journal.push(p.note),
}));
vi.mock("@/src/server/services/characterActions", () => ({ resolveCharacterActionContext: async () => ({}) }));
vi.mock("@/src/server/services/actorNumbers", () => ({ actorNumbersFor: () => ({ spell_attack_bonus: 7, spell_save_dc: 15, proficiency: 3 }) }));
vi.mock("@/src/server/services/combatOrder", () => ({ orderParticipants: (rows: unknown[]) => rows }));
vi.mock("@/src/server/services/engineSigning", () => ({ applySignedEngineChange: async () => undefined, cleDesJetons: () => ({}), readCombatParticipantsSigned: async () => lignes }));
vi.mock("@/src/server/services/jetonsDeDeplacement", () => ({ signerTeleport: () => "jeton" }));
vi.mock("@/src/server/services/marquesEtTransferts", () => ({ effetsDuCombat: async () => effetsEnJeu, porteurDeLaLigne: (l: { id: string; entity_id: string | null }, pcs: ReadonlySet<string>) => (l.entity_id && pcs.has(l.entity_id) ? l.entity_id : `participant:${l.id}`) }));
vi.mock("@/src/server/services/zonesLecture", () => ({
  campDeLaLigne: (l: { is_ally: boolean }) => (l.is_ally ? "a" : "b"),
  posOf: (l: { pos_x: number | null; pos_y: number | null }) => (l.pos_x === null || l.pos_y === null ? null : { x: l.pos_x, y: l.pos_y }),
}));
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: () => 9 } }));
vi.mock("@/src/server/services/ecrireUsages", () => ({ ecrireUsages: () => async (_id: string, u: Record<string, unknown>) => void ecrits.usages.push(u), ecrireUsagesSignes: () => async () => undefined }));
vi.mock("@/src/server/services/opportunitesTable", () => ({ prendreOffre: async (_s: unknown, p: { usage: Record<string, unknown> }) => (ecrits.offres.push(p.usage), true) }));
vi.mock("@/src/server/services/targetedRoll", () => ({ applyResolvedEffects: async (_s: unknown, p: { effects: ResolvedEffect[] }) => (ecrits.effets.push(...p.effects), { changes: [] }) }));
vi.mock("@/src/server/services/turnBudgetWrite", () => ({ spendTurnBudgetFor: async () => ({ over: false }) }));
vi.mock("@/src/server/services/zonesALaTable", () => ({ eclaterLesConvoques: async () => [] }));

const { brulureALaTouche, proposerLaRiposte, suiteDeLaTouche } = await import("./pouvoirsDuConvoqueTable");
const { riposterALaTable, soignerAuContact } = await import("./gestesDuConvoqueTable");
const supabase = {} as SupabaseClient<Database>;
const combat = { id: "c1", campaign_id: "camp", status: "running", round: 2, turn_index: 0 } as unknown as CombatRow;
const pcs = new Set(["pj"]);
const ligne = (p: Partial<CombatParticipantRow> & { id: string }): CombatParticipantRow =>
  ({ entity_id: null, label: p.id, is_ally: true, conditions: [], pos_x: null, pos_y: null, hp_current: 20, hp_max: 20, temp_hp: 0, ac: 10, summoned_by: null, source_rule_key: null, turn_usage: null, resources_used: {}, combat_id: "c1", controlled_by: null, ...p }) as unknown as CombatParticipantRow;
const maitre = ligne({ id: "ysolde", entity_id: "pj", label: "Ysolde" });
const esprit = (p: Partial<CombatParticipantRow> = {}) => ligne({ id: "esprit", label: "Esprit", summoned_by: "ysolde", source_rule_key: "appel", ...p });
const garde = (p: Partial<CombatParticipantRow> = {}) => ligne({ id: "garde", label: "le garde", is_ally: false, ...p });
const des = (count: number, faces: number) => ({ op: "dice" as const, count, faces });

beforeEach(() => {
  ecrits.effets = [];
  ecrits.usages = [];
  ecrits.offres = [];
  ecrits.journal = [];
  effetsEnJeu = [];
  fiche = {
    kind: "monster",
    statBlock: { speed: { walk: { value: 9, unit: "m" } }, profile_formulas: { base_level: 3, attack_bonus: { op: "ref", name: "spell_attack_bonus" }, armor_class: { op: "num", value: 14 }, hit_points: { op: "num", value: 20 } } },
    actions: {
      actions: [
        { id: "griffe", name: "Griffe", description: "Corps à corps, allonge 1,50 m.", damage: [{ dice: des(1, 6), type: "slashing" }] },
        { id: "colere", name: "Colère (réaction)", description: "", play: { cost: "reaction", riposte: { attack: "Griffe" }, moves: { speed_fraction: 0.5, toward_enemy: true } } },
        { id: "baume", name: "Baume (1/jour)", description: "", play: { cost: "action", usage: { kind: "per_day", times: 1 }, effects: [{ action: "heal", who: "target", amount: des(2, 8) }] } },
      ],
    },
  };
});

describe("V4-258 — à la table", () => {
  it("qui touche une créature qui brûle subit ses dégâts ; une autre cible ne lit rien", async () => {
    const braise = zDurableEffect.parse({ id: "braise", label: { fr: "Braise" }, conditions: [], modifiers: [], duration: { unit: "permanent" }, concentration: false, ends_on: [], token: null, zone: { area: { shape: "emanation", size: 1.5, origin: "self" }, anchor: "bearer", affects: "all", hits: [{ when: ["touched"], damage: { amount: des(1, 10), damage_type: "fire" } }] } });
    effetsEnJeu = passifsDuConvoque([{ name: "Braise", passive: [braise] }], { bearer: "participant:esprit", refs: {}, epargnes: [], round: 1 }).map((x) => x.effet);
    const p = { campaignId: "camp", combatId: "c1", attaquant: garde(), pcEntityIds: pcs, callerIsGm: true };
    const r = await brulureALaTouche(supabase, { ...p, cible: esprit() });
    expect(r.effects).toEqual([{ action: "deal_damage", who: "participant:garde", amount: 10, damage_type: "fire" }]);
    expect(r.faits).toEqual(["Braise : le garde subit 10 dégâts de feu."]);
    expect((await brulureALaTouche(supabase, { ...p, cible: maitre })).effects).toEqual([]);
  });

  it("la touche pose son état jusqu'à la fin du prochain tour de la cible, seulement si la condition est remplie", async () => {
    const play = { cost: "action" as const, riders: [{ kind: "condition" as const, condition: "paralyzed", if_condition: "poisoned" }] };
    const base = { play, nom: "Griffe (spectrale)", attaquant: esprit(), combat, campaignId: "camp", pcEntityIds: pcs, locale: "fr" as const };
    const sain = garde();
    expect((await suiteDeLaTouche(supabase, { ...base, cible: sain, lignes: [maitre, esprit(), sain] }))?.tenue).toBeNull();
    const empoisonne = garde({ conditions: ["poisoned"] });
    const r = await suiteDeLaTouche(supabase, { ...base, cible: empoisonne, lignes: [maitre, esprit(), empoisonne] });
    expect(r?.effects).toEqual([{ action: "apply_condition", who: "participant:garde", key: "paralyzed" }]);
    expect(r?.tenue?.effet.untilTurnEnd).toEqual({ actor: "participant:garde", left: 1 });
  });

  it("blessée, elle se voit offrir sa riposte ; au contact elle frappe, plus loin elle avance de la moitié de sa Vitesse", async () => {
    lignes = [maitre, esprit(), garde()];
    expect(await proposerLaRiposte(supabase, { campaignId: "camp", combat, convoque: esprit(), source: garde(), lignes, callerIsGm: true, locale: "fr" })).toEqual(["Esprit peut répondre à le garde (Colère)."]);
    expect(JSON.stringify(ecrits.offres)).toContain("riposte-de-convoque");
    const usage = { reaction_at: null, once: {} } as never;
    const commun = { campaignId: "camp", userId: "u", reagir: true, locale: "fr" as const, combat, callerIsGm: true, usage, stamp: "2:0", offre: { regle: "riposte-de-convoque", sourceId: "garde" } };
    const pres = await riposterALaTable(supabase, { ...commun, lignes, convoque: esprit(), source: garde() });
    expect(pres.ok && pres.faits[0]).toMatch(/^Colère : Esprit frappe le garde avec Griffe/);
    expect(ecrits.effets[0]).toMatchObject({ action: "deal_damage", who: "participant:garde", by: "participant:esprit" });
    ecrits.effets = [];
    const loin = await riposterALaTable(supabase, { ...commun, lignes, convoque: esprit({ pos_x: 0, pos_y: 0 }), source: garde({ pos_x: 9, pos_y: 0 }) });
    expect(loin).toMatchObject({ ok: true, faits: ["Colère : Esprit peut se déplacer de 4,5 m vers le garde, sans attaque d'opportunité."] });
    expect(ecrits.effets).toEqual([]);
  });

  it("son soin se donne une fois, à une autre créature de son camp et à portée", async () => {
    const appel = { campaignId: "camp", combatId: "c1", participantId: "esprit", userId: "u", locale: "fr" as const };
    lignes = [maitre, esprit(), garde()];
    expect(await soignerAuContact(supabase, { ...appel, cibleId: "garde" })).toEqual({ ok: false, reason: "no_target" });
    expect(await soignerAuContact(supabase, { ...appel, cibleId: "esprit" })).toEqual({ ok: false, reason: "no_target" });
    expect(await soignerAuContact(supabase, { ...appel, cibleId: "ysolde" })).toMatchObject({ ok: true });
    expect(ecrits.effets).toEqual([{ action: "heal", who: "participant:ysolde", amount: 20 }]);
    expect(ecrits.usages).toEqual([{ "convoque:baume": 1 }]);
    lignes = [maitre, esprit({ resources_used: { "convoque:baume": 1 } }), garde()];
    expect(await soignerAuContact(supabase, { ...appel, cibleId: "ysolde" })).toEqual({ ok: false, reason: "spent" });
    lignes = [{ ...maitre, pos_x: 9, pos_y: 0 }, esprit({ pos_x: 0, pos_y: 0 }), garde()];
    expect(await soignerAuContact(supabase, { ...appel, cibleId: "ysolde" })).toEqual({ ok: false, reason: "too_far" });
  });
});
