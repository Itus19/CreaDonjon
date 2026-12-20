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
    { name: "Scare (1/Day)", text: "Wisdom Saving Throw: DC 30, one creature within 20 feet. Failure: The target has the Frightened condition. At the end of each of its turns, the target repeats the save, ending the effect on itself on a success. After 1 minute, it succeeds automatically." },
    { name: "Dreadful Glare", text: "Wisdom Saving Throw: DC 1, one creature the mummy can see within 60 feet. Failure: The target has the Frightened condition until the end of the mummy's next turn. Success: The target is immune to this mummy's Dreadful Glare for 24 hours." },
    { name: "Spellcasting", text: "The dragon casts one of the following spells, using Charisma as the spellcasting ability (spell save DC 15): 1/Day Each: Fireball" },
  ],
};

let lignes: CombatParticipantRow[] = [];
const combat = { id: "c", campaign_id: "camp", status: "running", round: 2, turn_index: 0, session_id: null } as unknown as CombatRow;
const ecrits: { id: string; turnUsage?: unknown }[] = [];
const patchs: { participantId: string; patch: Record<string, unknown> }[] = [];
const effets: ResolvedEffect[][] = [];
let contreurs: { regle: string; label: string; activation: { event_operations: { op: string; scope?: string }[] } }[] = [];
let annule = false;
let impose = false;
/** V4-180 : la sauvegarde du sort a l'Avantage si on combat la cible (Domination). */
let combattue = false;

vi.mock("@/src/server/repos/combats", () => ({
  getCombatById: async () => combat,
  listCombatParticipants: async () => lignes,
  updateCombatParticipant: async (_s: unknown, id: string, patch: { turnUsage?: unknown }) => {
    ecrits.push({ id, ...patch });
    return {};
  },
}));
vi.mock("@/src/server/repos/blocks", () => ({ listBlocksByTypeForEntities: async (_s: unknown, ids: string[]) => (ids.includes("dragonne") ? [{ entity_id: "dragonne", data: DRAGONNE }] : []) }));
vi.mock("@/src/server/repos/campaigns", () => ({ getCampaignById: async () => ({ id: "camp", world_id: "w" }), listCampaignCharacters: async () => [{ entity_id: "kaelis", is_pc: true, user_id: joueuse }] }));
/** V4-154 : les demandes de sauvegarde faites aux PJ joués par une personne, et les réactions d'alliés notées. */
let joueuse: string | null = null;
const demandes: { targetId: string; targetUserId: string | null; label: string; ability: string; dc: number; effect: Record<string, unknown> }[] = [];
let alliesNotes: unknown[] = [];
vi.mock("@/src/server/repos/saveRequests", () => ({
  insertSaveRequest: async (_s: unknown, p: (typeof demandes)[number]) => {
    demandes.push(p);
    return { id: "sr" };
  },
}));
vi.mock("@/src/server/services/rollWindows", () => ({ reactionsDesAllies: async () => alliesNotes }));
vi.mock("@/src/server/services/combats", () => ({
  checkCombatAccess: async () => "ok",
  getParticipantCharacteristics: async () => ({ kind: "none" }),
  journalCombatEvent: async () => undefined,
  patchCombatParticipant: async (_s: unknown, p: { participantId: string; patch: Record<string, unknown> }) => {
    patchs.push(p);
    return null;
  },
}));
const comptes: { callerIsGm: boolean; lignes: { id: string; usage: { once: Record<string, string>; reaction_at: string | null } }[] }[] = [];
const signes: { participantId: string; resourcesUsed?: Record<string, number> }[] = [];
let appliquesSignes = 0;
let des: { count: number; faces: number; label: string; source: string }[] = [];
/** V4-169 : le sort suspendu pris par l'écriture conditionnelle ; `dejaPris` : une autre réponse l'a pris avant. */
const prises: { id: string; cle: string; usage: { once: Record<string, string> } }[] = [];
let dejaPris = false;
vi.mock("@/src/server/services/opportunitesTable", () => ({
  ecrireComptes: async (_s: unknown, p: (typeof comptes)[number]) => {
    comptes.push(p);
  },
  prendreOffre: async (_s: unknown, p: (typeof prises)[number]) => {
    if (dejaPris) return false;
    prises.push(p);
    return true;
  },
}));
vi.mock("@/src/server/services/engineSigning", () => ({
  readCombatParticipantsSigned: async () => lignes,
  readCombatStatblocksForEngine: async () => [{ entity_id: "dragonne", data: DRAGONNE }],
  setParticipantUsageForEngine: async (_s: unknown, p: (typeof signes)[number]) => {
    signes.push(p);
  },
}));
const effetsDurables: { bearer: unknown; payload: Record<string, unknown> }[] = [];
/** V4-197 : les effets lus sur la ligne du lanceur (un sort volé). */
let effetsDuLanceur: { combat_participant_id: string; entity_id: null; id: string; label: string; source_key: string; modifiers: unknown; duration: unknown; payload: unknown }[] = [];
let seulSurSoi = false;
vi.mock("@/src/server/repos/activeEffects", () => ({
  listFeatureEffectsForBearers: async () => effetsDuLanceur,
  insertFeatureEffect: async (_s: unknown, p: { bearer: unknown; payload: Record<string, unknown> }) => {
    effetsDurables.push(p);
  },
}));
/** V4-195 (Sanctuaire) : les effets du combat, lus pour la garde d'une cible. */
let effetsDuCombatLus: { bearer: string; label: string; garde?: { ability: string; dc: number } }[] = [];
vi.mock("@/src/server/services/marquesEtTransferts", () => ({
  effetsDuCombat: async () => effetsDuCombatLus,
  porteurDeLaLigne: (l: CombatParticipantRow, pcs: ReadonlySet<string>) => (l.entity_id && pcs.has(l.entity_id) ? l.entity_id : `participant:${l.id}`),
}));
vi.mock("@/src/server/services/effectExpiry", () => ({ expireFeatureEffects: async () => [] }));
vi.mock("@/src/server/services/characterActions", () => ({ resolveCharacterActionContext: async () => ({ entityId: "kaelis" }) }));
vi.mock("@/src/server/services/reactionsDuPj", () => ({ reactionsDuPj: async () => contreurs }));
vi.mock("@/src/server/services/contresortDuPj", () => ({ contrerLeSortDUnPnj: async () => ({ annule, seulSurSoi, faits: [annule ? "Le sort se dissipe." : "Le sort passe."] }) }));
vi.mock("@/src/server/services/targetedRoll", () => ({
  applyResolvedEffects: async (_s: unknown, p: { effects: ResolvedEffect[]; signedWrites?: unknown }) => {
    effets.push(p.effects);
    if (p.signedWrites) appliquesSignes++;
    return { changes: [] };
  },
  targetDamageDefenses: async () => undefined,
  targetSaveBonus: async () => ({ bonus: 0, hint: null, dice: des, situation: { avantage: "normal", bonus: 0, raisons: [] } }),
}));
vi.mock("@/src/server/services/npcSpellCasting", () => ({
  chargerSortsDesPnj: async () =>
    new Map([
      [
        "fireball",
        {
          key: "fireball", nom: "Boule de feu", niveau: 3, genre: "save", sauvegarde: { caracteristique: "dex", surReussite: "half" }, typeDegats: "fire", impose, concentration: impose, scaling: undefined, zone: null, composantes: ["V", "S", "M"],
          effets: impose ? { __v: 2, targets: { kind: "creature" }, effects: [{ action: "saving_throw", who: "target", ability: "dex", dc: { op: "num", value: 15 }, ...(combattue ? { advantage_if_fighting: true } : {}), on_fail: [{ action: "apply_condition", who: "target", key: "restrained" }] }], durable_effects: [{ id: "tenu", label: "Tenu", conditions: ["restrained"], modifiers: [], duration: { kind: "concentration" }, repeat_save: { ability: "dex", when: "turn_end" } }] } : undefined,
        },
      ],
    ]),
  resoudreSortDePnj: (p: { cibles: { id: string; demandee?: true }[] }) => ({
    faits: ["La dragonne lance Boule de feu."],
    degats: new Map(p.cibles.filter((c) => !c.demandee).map((c) => [c.id, 20])),
    niveau: 3,
    ratees: p.cibles.filter((c) => !c.demandee).map((c) => c.id),
    figes: Object.fromEntries(p.cibles.filter((c) => c.demandee).map((c) => [c.id, 20])),
  }),
}));

const { lancerPourUnMonstre, repondreContresortDuPj, SORT_DE_MONSTRE_EN_ATTENTE } = await import("./monstresALaTable");
const supabase = {} as SupabaseClient<Database>;
const base = { campaignId: "camp", combatId: "c", userId: "mj", acteurId: "dragonne", locale: "fr" as const };

beforeEach(() => {
  lignes = [ligne({ id: "dragonne", entity_id: "dragonne" }), ligne({ id: "pj", entity_id: "kaelis", is_ally: true }), ligne({ id: "garde", is_ally: true, source_kind: "manual" as CombatParticipantRow["source_kind"] })];
  ecrits.length = 0;
  comptes.length = 0;
  prises.length = 0;
  dejaPris = false;
  signes.length = 0;
  appliquesSignes = 0;
  des = [];
  impose = false;
  combattue = false;
  effetsDurables.length = 0;
  patchs.length = 0;
  effets.length = 0;
  contreurs = [];
  annule = false;
  joueuse = null;
  demandes.length = 0;
  alliesNotes = [];
  effetsDuCombatLus = [];
  effetsDuLanceur = [];
  seulSurSoi = false;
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
    const r = await repondreContresortDuPj(supabase, { campaignId: "camp", combat, lignes, reacteur: lignes[1]!, lanceur: lignes[0]!, userId: "mj", contrer: true, callerIsGm: true, locale: "fr" });
    expect(r).toEqual({ ok: true, faits: ["Le sort se dissipe."] });
    expect(effets).toEqual([]);
    expect(patchs).toEqual([]);
  });

  it("V4-197 — Voleur de sorts : annulé pour qui réagit seulement ; le sort part sur l'autre cible cochée", async () => {
    contreurs = [{ regle: "arnaqueur-voleur", label: "Voleur de sorts", activation: { event_operations: [{ op: "cancel", scope: "self" }] } }];
    annule = true;
    seulSurSoi = true;
    const attente = JSON.stringify({ stamp: "2:0", quoi: { kind: "sort", cle: "fireball" }, cibleIds: ["pj", "garde"] });
    lignes[0] = ligne({ id: "dragonne", entity_id: "dragonne", turn_usage: { reaction_at: null, once: { [SORT_DE_MONSTRE_EN_ATTENTE]: attente } } });
    const r = await repondreContresortDuPj(supabase, { campaignId: "camp", combat, lignes, reacteur: lignes[1]!, lanceur: lignes[0]!, userId: "mj", contrer: true, callerIsGm: true, locale: "fr" });
    expect(r.ok).toBe(true);
    expect(effets.flat().filter((e) => e.action === "deal_damage").map((e) => e.who)).toEqual(["participant:garde"]);
  });

  it("V4-197 — un sort qu'on lui a volé ne se lance plus", async () => {
    effetsDuLanceur = [
      {
        id: "e1",
        combat_participant_id: "dragonne",
        entity_id: null,
        label: "Sort perdu",
        source_key: "arnaqueur-voleur",
        modifiers: [],
        duration: { remainingRounds: 4800, untilTurnEnd: null, untilRest: false },
        payload: { effectId: "x", activationId: "vol:fireball", source: "kaelis", conditions: [], endsOn: [], concentration: false, tokenGrants: null, tokenUsesLeft: 0, startedRound: null, sortVole: { cle: "fireball", vers: "vole" } },
      },
    ];
    const r = await lancerPourUnMonstre(supabase, { ...base, quoi: { kind: "sort", cle: "fireball" }, cibleIds: ["pj"] });
    expect(r).toEqual({ ok: false, reason: "sort_vole" });
  });

  it("laissé passer : le sort part tel quel, sans se suspendre de nouveau", async () => {
    contreurs = [{ regle: "counterspell", label: "Contresort", activation: { event_operations: [{ op: "cancel" }] } }];
    const attente = JSON.stringify({ stamp: "2:0", quoi: { kind: "sort", cle: "fireball" }, cibleIds: ["pj"] });
    lignes[0] = ligne({ id: "dragonne", entity_id: "dragonne", turn_usage: { reaction_at: null, once: { [SORT_DE_MONSTRE_EN_ATTENTE]: attente } } });
    const r = await repondreContresortDuPj(supabase, { campaignId: "camp", combat, lignes, reacteur: lignes[1]!, lanceur: lignes[0]!, userId: "mj", contrer: false, callerIsGm: true, locale: "fr" });
    expect(r.ok).toBe(true);
    expect(effets.flat()).toEqual([{ action: "deal_damage", who: "participant:pj", amount: 20, damage_type: "fire" }]);
    expect(patchs[0]?.patch).toEqual({ resourcesUsed: { "spell:fireball": 1 } });
  });

  it("la joueuse laisse passer : le sort part au nom de la joueuse, écritures signées", async () => {
    const attente = JSON.stringify({ stamp: "2:0", quoi: { kind: "sort", cle: "fireball" }, cibleIds: ["pj"] });
    lignes[0] = ligne({ id: "dragonne", entity_id: "dragonne", turn_usage: { reaction_at: null, once: { [SORT_DE_MONSTRE_EN_ATTENTE]: attente } } });
    const r = await repondreContresortDuPj(supabase, { campaignId: "camp", combat, lignes, reacteur: lignes[1]!, lanceur: lignes[0]!, userId: "joueuse", contrer: false, callerIsGm: false, locale: "fr" });
    expect(r.ok).toBe(true);
    expect(comptes[0]?.callerIsGm).toBe(false);
    // V4-169 : le sort suspendu quitte la ligne de la dragonne par l'écriture conditionnelle.
    expect(prises).toHaveLength(1);
    expect(prises[0]).toMatchObject({ id: "dragonne", cle: SORT_DE_MONSTRE_EN_ATTENTE });
    expect(prises[0]!.usage.once[SORT_DE_MONSTRE_EN_ATTENTE]).toBeUndefined();
    expect(appliquesSignes).toBe(1);
    expect(patchs).toEqual([]);
    expect(signes).toEqual([{ campaignId: "camp", participantId: "dragonne", resourcesUsed: { "spell:fireball": 1 } }]);
  });

  it("V4-169 : la joueuse et le MJ au même instant : la seconde réponse ne relance pas le sort", async () => {
    const attente = JSON.stringify({ stamp: "2:0", quoi: { kind: "sort", cle: "fireball" }, cibleIds: ["pj"] });
    lignes[0] = ligne({ id: "dragonne", entity_id: "dragonne", turn_usage: { reaction_at: null, once: { [SORT_DE_MONSTRE_EN_ATTENTE]: attente } } });
    dejaPris = true;
    const r = await repondreContresortDuPj(supabase, { campaignId: "camp", combat, lignes, reacteur: lignes[1]!, lanceur: lignes[0]!, userId: "mj", contrer: false, callerIsGm: true, locale: "fr" });
    expect(r).toEqual({ ok: false, reason: "plus_en_attente" });
    expect(effets).toEqual([]);
    expect(comptes).toEqual([]);
  });

  it("la joueuse contre : sa réaction datée dans le même geste", async () => {
    contreurs = [{ regle: "counterspell", label: "Contresort", activation: { event_operations: [{ op: "cancel" }] } }];
    annule = true;
    const attente = JSON.stringify({ stamp: "2:0", quoi: { kind: "sort", cle: "fireball" }, cibleIds: ["pj"] });
    lignes[0] = ligne({ id: "dragonne", entity_id: "dragonne", turn_usage: { reaction_at: null, once: { [SORT_DE_MONSTRE_EN_ATTENTE]: attente } } });
    lignes[1] = ligne({ id: "pj", entity_id: "kaelis", is_ally: true, turn_usage: { reaction_at: null, once: { "reaction:counterspell:dragonne": "2:0" } } });
    const r = await repondreContresortDuPj(supabase, { campaignId: "camp", combat, lignes, reacteur: lignes[1]!, lanceur: lignes[0]!, userId: "joueuse", contrer: true, callerIsGm: false, locale: "fr" });
    expect(r).toEqual({ ok: true, faits: ["Le sort se dissipe."] });
    const pj = comptes[0]?.lignes.find((l) => l.id === "pj")?.usage;
    expect(pj?.reaction_at).toBe("2:0");
    expect(pj?.once["reaction:counterspell:dragonne"]).toBeUndefined();
  });

  it("l'état qu'impose le sort se pose sur les cibles qui ratent", async () => {
    impose = true;
    await lancerPourUnMonstre(supabase, { ...base, quoi: { kind: "sort", cle: "fireball" }, cibleIds: ["pj"] });
    expect(effets.flat()).toContainEqual({ action: "apply_condition", who: "participant:pj", key: "restrained" });
    // Tenu par un effet qui dure : sauvegarde répétée contre le DD de l'incantation, concentration de la dragonne.
    expect(effetsDurables).toHaveLength(1);
    expect(effetsDurables[0]?.bearer).toEqual({ participantId: "pj" });
    expect(JSON.stringify(effetsDurables[0]?.payload)).toContain("participant:dragonne");
    expect(JSON.stringify(effetsDurables[0]?.payload)).toMatch(/"repeatSave":\{"ability":"dex","dc":15\}/);
  });

  it("la Bénédiction d'une cible : son d4 s'ajoute à sa sauvegarde, et le journal le dit", async () => {
    des = [{ count: 1, faces: 4, label: "Bénédiction", source: "bless" }];
    const r = await lancerPourUnMonstre(supabase, { ...base, quoi: { kind: "sauvegarde", nom: "Fire Breath (Recharge 5–6)" }, cibleIds: ["pj"] });
    expect(r.ok && r.faits.some((f) => /^pj ajoute [1-4] à sa sauvegarde \(Bénédiction\)\.$/.test(f))).toBe(true);
  });
});

describe("V4-115 — une action légendaire portée par le moteur, à la table (esquisse A)", () => {
  const BALAYAGE = {
    name: "Balayage",
    text: "Dexterity Saving Throw: DC 16, each creature in a 10-foot Emanation originating from the dragon. Failure: 13 (2d8 + 4) Bludgeoning damage. Success: Half damage. The dragon can't take this action again until the start of its next turn.",
  };
  beforeEach(() => {
    DRAGONNE.legendary_actions = [BALAYAGE] as never[];
    // La personne joue d'abord (initiative 20) : le tour en cours n'est pas celui de la dragonne.
    lignes = [ligne({ id: "dragonne", entity_id: "dragonne", initiative: 5 }), ligne({ id: "pj", entity_id: "kaelis", is_ally: true, initiative: 20 })];
  });

  it("hors de son tour : la sauvegarde part, le budget et le verrou s'écrivent avec, et le journal le dit", async () => {
    const r = await lancerPourUnMonstre(supabase, { ...base, quoi: { kind: "sauvegarde", nom: "Balayage" }, cibleIds: ["pj"], legendaire: "Balayage" });
    expect(r).toMatchObject({ ok: true });
    expect(r.ok && r.faits[0]).toBe("dragonne joue une action légendaire : Balayage (reste 2 sur 3).");
    expect(patchs[0]?.patch).toEqual({ resourcesUsed: { "legendary-actions": 1, "legendary-lock:balayage": 1 } });
  });

  it("verrouillée depuis son dernier tour, ou pendant son propre tour : refusée", async () => {
    lignes[0] = ligne({ id: "dragonne", entity_id: "dragonne", initiative: 5, resources_used: { "legendary-actions": 1, "legendary-lock:balayage": 1 } });
    expect(await lancerPourUnMonstre(supabase, { ...base, quoi: { kind: "sauvegarde", nom: "Balayage" }, cibleIds: ["pj"], legendaire: "Balayage" })).toEqual({ ok: false, reason: "legendaire_impossible" });
    lignes[0] = ligne({ id: "dragonne", entity_id: "dragonne", initiative: 25 });
    expect(await lancerPourUnMonstre(supabase, { ...base, quoi: { kind: "sauvegarde", nom: "Balayage" }, cibleIds: ["pj"], legendaire: "Balayage" })).toEqual({ ok: false, reason: "legendaire_impossible" });
    expect(patchs).toEqual([]);
  });
});

describe("V4-154 — la sauvegarde qu'un monstre impose à un PJ joué par une personne lui est demandée", () => {
  it("le Souffle : le PJ reçoit sa demande (dégâts figés, moitié sur une réussite), rien ne lui est appliqué ; le garde fait la sienne aussitôt", async () => {
    joueuse = "u-kaelis";
    const r = await lancerPourUnMonstre(supabase, { ...base, quoi: { kind: "sauvegarde", nom: "Fire Breath (Recharge 5–6)" }, cibleIds: ["pj", "garde"] });
    expect(r.ok).toBe(true);
    expect(demandes).toHaveLength(1);
    const d = demandes[0]!;
    expect(d).toMatchObject({ targetId: "pj", targetUserId: "u-kaelis", ability: "dex", dc: 17 });
    const surEchec = (d.effect.on_fail as { damage: number; damage_type: string }).damage;
    expect(surEchec).toBeGreaterThan(0);
    expect(d.effect.on_success).toEqual({ damage: Math.floor(surEchec / 2), damage_type: "fire", conditions: [] });
    expect(effets.flat().filter((e) => e.action === "deal_damage").map((e) => e.who)).toEqual(["participant:garde"]);
    if (!r.ok) return;
    expect(r.faits.join(" ")).toContain("demandée à pj");
  });

  it("le PJ que le MJ joue (sans personne) : le serveur lance pour lui, comme avant", async () => {
    const r = await lancerPourUnMonstre(supabase, { ...base, quoi: { kind: "sauvegarde", nom: "Fire Breath (Recharge 5–6)" }, cibleIds: ["pj"] });
    expect(r.ok).toBe(true);
    expect(demandes).toEqual([]);
  });

  it("un sort qui impose un état : la demande porte l'état, l'effet qui le tient et le Contre-charme d'un allié noté par le MJ", async () => {
    joueuse = "u-kaelis";
    impose = true;
    alliesNotes = [{ choice: { kind: "ally" }, view: { label: "Contre-charme" } }];
    lignes[1] = ligne({ id: "pj", entity_id: "kaelis", is_ally: true });
    const r = await lancerPourUnMonstre(supabase, { ...base, quoi: { kind: "sort", cle: "fireball" }, cibleIds: ["pj"] });
    expect(r.ok).toBe(true);
    expect(demandes).toHaveLength(1);
    expect(demandes[0]!.effect).toMatchObject({
      on_fail: { damage: 20, damage_type: "fire", conditions: ["restrained"] },
      on_success: { damage: 10, conditions: [] },
      source: { spell: true, conditions: ["restrained"] },
      allies: alliesNotes,
    });
    expect(demandes[0]!.effect.hold).toMatchObject({ source_key: "fireball" });
    // Ni dégâts ni état posés sur le PJ avant sa réponse.
    expect(effets.flat().filter((e) => "who" in e && e.who === "participant:pj")).toEqual([]);
    expect(effetsDurables).toEqual([]);
  });

  it("V4-180 : un sort « avec l'Avantage si on la combat » (Domination) : la demande le dit, deux vrais d20", async () => {
    joueuse = "u-kaelis";
    impose = true;
    combattue = true;
    lignes[1] = ligne({ id: "pj", entity_id: "kaelis", is_ally: true });
    const r = await lancerPourUnMonstre(supabase, { ...base, quoi: { kind: "sort", cle: "fireball" }, cibleIds: ["pj"] });
    expect(r.ok).toBe(true);
    expect(demandes[0]!.effect.roll_mode).toBe("advantage");
    expect(demandes[0]!.label).toContain("· avantage");
  });
});

describe("V4-195 — Sanctuaire : le monstre qui vise le porteur de la garde fait d'abord son JS", () => {
  it("raté : la cible sort du sort ; sans autre cible, le sort est perdu et l'usage part", async () => {
    // Fireball sans zone dans ce faux sort : il vise ; DD 30, la sauvegarde rate toujours.
    effetsDuCombatLus = [{ bearer: "kaelis", label: "Sanctuaire", garde: { ability: "wis", dc: 30 } }];
    const r = await lancerPourUnMonstre(supabase, { ...base, quoi: { kind: "sort", cle: "fireball" }, cibleIds: ["pj"] });
    expect(r).toMatchObject({ ok: true, enAttente: false });
    if (!r.ok) return;
    expect(r.faits.join(" ")).toContain("ne peut se résoudre à viser pj (Sanctuaire");
    expect(r.faits.join(" ")).toContain("est perdu");
    expect(effets.flat()).toEqual([]);
    expect(patchs[0]?.patch).toEqual({ resourcesUsed: { "spell:fireball": 1 } });
  });

  it("réussi (DD 1) : le sort part sur sa cible", async () => {
    effetsDuCombatLus = [{ bearer: "kaelis", label: "Sanctuaire", garde: { ability: "wis", dc: 1 } }];
    const r = await lancerPourUnMonstre(supabase, { ...base, quoi: { kind: "sort", cle: "fireball" }, cibleIds: ["pj"] });
    if (!r.ok) throw new Error("refusé");
    expect(r.faits.join(" ")).toContain("passe outre Sanctuaire");
    expect(effets.flat()).toEqual([{ action: "deal_damage", who: "participant:pj", amount: 20, damage_type: "fire" }]);
  });
});

describe("V4-195 — Clignotement : la cible passée sur le Plan Éthéré sort du sort", () => {
  it("seule cible éthérée : le sort est perdu, rien ne s'applique, l'usage part", async () => {
    lignes = lignes.map((l) => (l.id === "pj" ? { ...l, conditions: ["ethere"] } : l));
    const r = await lancerPourUnMonstre(supabase, { ...base, quoi: { kind: "sort", cle: "fireball" }, cibleIds: ["pj"] });
    if (!r.ok) throw new Error("refusé");
    expect(r.faits.join(" ")).toContain("sur le Plan Éthéré");
    expect(r.faits.join(" ")).toContain("est perdu");
    expect(effets.flat()).toEqual([]);
  });
});

describe("V4-195 — Lenteur : le sort somatique d'un monstre ralenti peut échouer", () => {
  it("100 % d'échec : le sort échoue, rien ne s'applique, l'usage part", async () => {
    effetsDuLanceur = [
      {
        id: "e-lent",
        combat_participant_id: "dragonne",
        entity_id: null,
        label: "Lenteur",
        source_key: "slow",
        modifiers: [{ target: "spell_failure.somatic", op: "set", value: 100 }],
        duration: { remainingRounds: 10, untilTurnEnd: null, untilRest: false },
        payload: { effectId: "slow", activationId: "slow", source: "kaelis", conditions: [], endsOn: [], concentration: true, tokenGrants: null, tokenUsesLeft: 0, startedRound: 1 },
      },
    ];
    const r = await lancerPourUnMonstre(supabase, { ...base, quoi: { kind: "sort", cle: "fireball" }, cibleIds: ["pj"] });
    if (!r.ok) throw new Error("refusé");
    expect(r.faits.join(" ")).toContain("gestes trop lents");
    expect(effets.flat()).toEqual([]);
    expect(patchs[0]?.patch).toEqual({ resourcesUsed: { "spell:fireball": 1 } });
  });
});

describe("V4-184 — à la table, l'état qui dure d'une capacité de monstre", () => {
  it("Effroi raté (DD 30) : l'état et l'effet qui le tient, sauvegarde refaite en fin de tour, une minute au plus", async () => {
    const r = await lancerPourUnMonstre(supabase, { ...base, quoi: { kind: "sauvegarde", nom: "Scare (1/Day)" }, cibleIds: ["garde"] });
    expect(r.ok).toBe(true);
    expect(effets.flat()).toContainEqual({ action: "apply_condition", who: "participant:garde", key: "frightened" });
    expect(effetsDurables).toHaveLength(1);
    expect(effetsDurables[0]).toMatchObject({ bearer: { participantId: "garde" } });
    expect(JSON.stringify(effetsDurables[0])).toContain("\"dc\":30");
  });

  it("Effroi demandé à un PJ joué par une personne : la demande porte l'effet qui le tient", async () => {
    joueuse = "u-kaelis";
    const r = await lancerPourUnMonstre(supabase, { ...base, quoi: { kind: "sauvegarde", nom: "Scare (1/Day)" }, cibleIds: ["pj"] });
    expect(r.ok).toBe(true);
    expect(demandes[0]!.effect).toMatchObject({ on_fail: { conditions: ["frightened"] }, hold: { label: "Scare" } });
    expect(effetsDurables).toEqual([]);
  });

  it("Regard effroyable réussi (DD 1) : la cible en est immunisée, puis n'est plus visée", async () => {
    const r = await lancerPourUnMonstre(supabase, { ...base, quoi: { kind: "sauvegarde", nom: "Dreadful Glare" }, cibleIds: ["garde"] });
    expect(r.ok).toBe(true);
    const marque = effets.flat().find((e) => e.action === "apply_condition");
    expect(marque).toEqual({ action: "apply_condition", who: "participant:garde", key: "immunise:dreadful-glare:dragonne" });
    expect(effetsDurables).toEqual([]);
    lignes[2] = { ...lignes[2]!, conditions: ["immunise:dreadful-glare:dragonne"] };
    expect(await lancerPourUnMonstre(supabase, { ...base, quoi: { kind: "sauvegarde", nom: "Dreadful Glare" }, cibleIds: ["garde"] })).toEqual({ ok: false, reason: "sans_cible" });
  });
});
