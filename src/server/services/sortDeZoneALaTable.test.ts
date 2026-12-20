import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import type { CiblesDuJeu } from "@/src/server/services/characterActions";

// V4-124 : `variante` simule une table dont la fiche d'un état change son effet.
let variante: Record<string, unknown> | null = null;
vi.mock("@/src/server/services/definitionsDEtats", async () => {
  const { SRD_CONDITION_EFFECTS } = await import("@/src/core/rules/etats");
  const lire = async () => ({ ...SRD_CONDITION_EFFECTS, ...(variante ?? {}) });
  return { definitionsDEtatsDeLaCampagne: lire, definitionsDEtatsDuRuleset: lire };
});
vi.mock("server-only", () => ({}));
vi.mock("@/src/server/services/engineSigning", () => ({ engineSigningKeyFromEnv: () => ({ id: "k", secret: Buffer.alloc(32, 7) }) }));

/** Les d20 des sauvegardes, dans l'ordre ; les dégâts du sort valent 28 pour tout le monde. */
let naturels: number[] = [];
const bonus: Record<string, number> = { worg: 2, ogre: -1 };
let demandeLeSort: { metamagie?: { ids: string[] } } = {};
let tenir = false;
/** V4-118 (H4) : une Boule de feu maison dont les 28 dégâts sont une réserve à partager. */
let enReserve = false;
let lanceurId = "e-kaelis";

vi.mock("@/src/server/services/participantSave", () => ({
  targetSaveBonus: async (_s: unknown, p: { target: CombatParticipantRow }) => ({ bonus: bonus[p.target.id] ?? 0, hint: null, dice: [], situation: { avantage: "normal", bonus: 0 } }),
}));

vi.mock("@/src/server/services/characterActions", () => ({
  castSpell: async (_s: unknown, p: { metamagie?: { ids: string[] }; jeu: { casterId: string; saveDc?: number; cibles: CiblesDuJeu | ((ids: readonly string[]) => CiblesDuJeu) } }) => {
    // Le VRAI exécuteur, sur une Boule de feu (Dex pour moitié, 28 dégâts de feu figés une fois).
    const { effectsV1ToV2 } = await import("@/src/core/rules/spellForm");
    const { runEffectList } = await import("@/src/core/rules/effectList");
    const { avecLeLanceur } = await vi.importActual<typeof import("@/src/server/services/characterActions")>("@/src/server/services/characterActions");
    const cibles = typeof p.jeu.cibles === "function" ? p.jeu.cibles(demandeLeSort.metamagie?.ids ?? []) : p.jeu.cibles;
    // `tenir` : la même sauvegarde impose À terre, tenu par la concentration (effet qui dure de l'exécuteur).
    const base = tenir
      ? effectsV1ToV2({ effects: [{ id: "e1", formula: { op: "dice", count: 8, faces: 6 }, damage_type: "fire", save: { ability: "dex", effect_on_success: "half" }, target: { immune_conditions_block: ["prone"] }, repeat_save: "turn_end" }] }, new Map([["spell_casting", { duration: { unit: "minute", amount: 1 }, concentration: true }]]))
      : effectsV1ToV2({ effects: [{ id: "e1", formula: { op: "dice", count: 8, faces: 6 }, damage_type: "fire", save: { ability: "dex", effect_on_success: "half" } }] });
    const enPool = (l: readonly import("@/src/core/rules/triggers").EffectNode[] | undefined) => l?.map((n) => (n.action === "deal_damage" ? { ...n, pool: true as const } : n));
    const charge = enReserve ? { ...base, effects: base.effects.map((e) => (e.action === "saving_throw" ? { ...e, on_fail: enPool(e.on_fail), on_pass: enPool(e.on_pass) } : e)) } : base;
    const joue = runEffectList({
      effects: charge.effects,
      durableEffects: charge.durable_effects,
      actorId: p.jeu.casterId,
      targetIds: cibles.map((c) => c.id),
      ctx: { actors: avecLeLanceur(cibles, p.jeu.casterId, { spell_save_dc: p.jeu.saveDc ?? 13 }) },
      originId: "test",
      currentTurn: null,
      round: null,
      rng: { nextInt: () => (naturels.shift() ?? 10) - 1 },
      sharedDice: () => 28,
    });
    return {
      slotLevelConsumed: 3,
      remainingSlots: 1,
      damage: { expression: "8d6", total: 28, trace: [] },
      ...(demandeLeSort.metamagie ? { metamagie: { ids: demandeLeSort.metamagie.ids, points: 1, gratuite: null } } : {}),
      ...(joue.ok ? { jeu: { effects: joue.effects, applied: joue.applied, ...(joue.reserve ? { reserve: joue.reserve } : {}) } } : {}),
    };
  },
}));

const { jouerSortDeZoneALaTable } = await import("./sortDeZoneALaTable");
const supabase = {} as SupabaseClient<Database>;

const ligne = (id: string, label: string, extra: Partial<CombatParticipantRow> = {}) => ({ id, label, entity_id: null, conditions: [], ...extra }) as unknown as CombatParticipantRow;
const worg = ligne("worg", "Worg");
const ogre = ligne("ogre", "Ogre");
const brann = ligne("brann", "Brann", { entity_id: "e-brann" });

const jouer = (cibles: CombatParticipantRow[], proteges?: { ids: string[]; faconneur: { actif: boolean; ecole: string | undefined }; modCharisme: number }, issuesImposees?: Map<string, "fail" | "disadvantage">, recul?: Parameters<typeof jouerSortDeZoneALaTable>[1]["recul"]) =>
  jouerSortDeZoneALaTable(supabase, {
    castBase: { entityId: "e-kaelis", campaignId: "c", spellKey: "fireball", slotLevel: 3, actorUserId: "u", locale: "fr" },
    campaignId: "c",
    worldId: "w",
    locale: "fr",
    casterEntityId: lanceurId,
    dc: 15,
    ability: "dex",
    imposes: [],
    cibles,
    pcEntityIds: new Set(["e-brann", "e-kaelis"]),
    appuye: false,
    niveauDuSort: 3,
    effectOnSuccess: "half",
    spellName: "Boule de feu",
    ...(proteges ? { proteges } : {}),
    ...(issuesImposees ? { issuesImposees } : {}),
    ...(recul ? { recul } : {}),
  });

beforeEach(() => {
  variante = null;
  naturels = [];
  tenir = false;
  enReserve = false;
  lanceurId = "e-kaelis";
  demandeLeSort = {};
});

describe("V4-118 (H4, esquisse A) : une réserve de dégâts dans un sort de zone à la table", () => {
  const COMBAT = "3b241101-e2bb-4255-8caf-4136c566a962";
  const w = ligne("7c9e6679-7425-40de-944b-e07fc1f90ae7", "Worg", { combat_id: COMBAT } as Partial<CombatParticipantRow>);
  const o = ligne("1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed", "Ogre", { combat_id: COMBAT } as Partial<CombatParticipantRow>);

  it("sur des créatures seulement : les sauvegardes se jouent, les dégâts attendent les parts", async () => {
    enReserve = true;
    lanceurId = "39335772-0a92-4ce8-befd-4a0e7eb42bb0";
    naturels = [14, 3]; // Worg réussit, Ogre rate.
    bonus[w.id] = 2;
    const r = await jouer([w, o]);
    if (!r.ok) throw new Error("refus");
    expect(r.effects.filter((e) => e.action === "deal_damage")).toEqual([]);
    expect(r.reserve).toMatchObject({ label: "Boule de feu", total: 28, plafond: null, cibles: [{ participantId: w.id, part: 14 }, { participantId: o.id, part: 14 }] });
    expect(r.faits).toEqual(["Worg : sauvegarde réussie, sa part de la réserve à répartir.", "Ogre : sauvegarde ratée, sa part de la réserve à répartir."]);
  });

  it("avec un PJ dans la zone : sa demande de sauvegarde attend « Infliger », prête dans le jeton", async () => {
    enReserve = true;
    lanceurId = "39335772-0a92-4ce8-befd-4a0e7eb42bb0";
    naturels = [3];
    const b = ligne("6fa459ea-ee8a-4ca4-894e-db77e160355e", "Brann", { entity_id: "e-brann", combat_id: COMBAT } as Partial<CombatParticipantRow>);
    const r = await jouer([w, b]);
    if (!r.ok) throw new Error("refus");
    expect(r.demandes).toEqual([]);
    expect(r.reserve).toMatchObject({ total: 28, cibles: [{ participantId: w.id, part: 14 }, { participantId: b.id, part: 14 }] });
    expect(r.faits).toContain("Sauvegarde DEX DD 15 demandée à Brann une fois la réserve répartie.");
    const { lireReserve } = await import("./jetonDeReserve");
    const jeton = lireReserve(r.reserve!.jeton, { id: "k", secret: Buffer.alloc(32, 7) });
    expect(jeton?.demandes).toEqual([expect.objectContaining({ participantId: b.id, ability: "dex", dc: 15 })]);
    expect(jeton?.sauvegardes).toEqual({ [w.id]: false });
  });
});

describe("jouerSortDeZoneALaTable (V4-144)", () => {
  it("V4-147 — un sort qui repousse : le monstre qui rate est annoncé (place signée), la demande du PJ porte le recul", async () => {
    naturels = [14, 3]; // Worg réussit, Ogre rate.
    const kaelis = ligne("39335772-0a92-4ce8-befd-4a0e7eb42bb0", "Kaelis", { entity_id: "e-kaelis", pos_x: 10.75, pos_y: 10.75 } as Partial<CombatParticipantRow>);
    const w = ligne("worg", "Worg", { pos_x: 12.25, pos_y: 10.75 } as Partial<CombatParticipantRow>);
    const o = ligne("7c9e6679-7425-40de-944b-e07fc1f90ae7", "Ogre", { pos_x: 10.75, pos_y: 12.25 } as Partial<CombatParticipantRow>);
    const push = { metres: 3, direction: "away" as const, cause: "Vague tonnante", source_id: kaelis.id, source_label: "Kaelis" };
    const b = ligne("brann", "Brann", { entity_id: "e-brann", pos_x: null, pos_y: null } as Partial<CombatParticipantRow>);
    const r = await jouer([w, o, b], undefined, undefined, { push, combatId: "3b241101-e2bb-4255-8caf-4136c566a962", lignes: [kaelis, w, o, b] });
    if (!r.ok) throw new Error("refus");
    expect(r.annonces).toHaveLength(1);
    expect(r.annonces[0]).toMatchObject({ cause: "Vague tonnante", cible: "Ogre", metres: 3, sens: "eloigner", source: "Kaelis" });
    expect(r.annonces[0]!.placement).toBeDefined();
    expect(r.demandes[0]!.effect.push).toEqual(push);
  });

  it("les dégâts une fois ; chaque monstre fait sa sauvegarde, lancée par le serveur", async () => {
    naturels = [14, 3]; // Worg 14 + 2 = 16 : réussie ; Ogre 3 − 1 : ratée.
    const r = await jouer([worg, ogre]);
    if (!r.ok) throw new Error("refus");
    expect(r.effects).toEqual([
      expect.objectContaining({ action: "deal_damage", who: "participant:worg", amount: 14, damage_type: "fire" }),
      expect.objectContaining({ action: "deal_damage", who: "participant:ogre", amount: 28, damage_type: "fire" }),
    ]);
    expect(r.faits).toEqual(["Worg : sauvegarde réussie, 14 dégâts.", "Ogre : sauvegarde ratée, 28 dégâts."]);
    expect(r.demandes).toEqual([]);
  });

  it("un PJ coché reçoit sa demande de sauvegarde, dégâts figés (moitié sur une réussite)", async () => {
    naturels = [3];
    const r = await jouer([worg, brann]);
    if (!r.ok) throw new Error("refus");
    expect(r.demandes).toHaveLength(1);
    expect(r.demandes[0]).toMatchObject({ cible: { id: "brann" }, label: "Boule de feu · JS Dextérité DD 15", ability: "dex", dc: 15, effect: { on_fail: { damage: 28 }, on_success: { damage: 14 }, source: { spell: true } } });
    expect(r.effects.map((e) => ("who" in e ? e.who : null))).toEqual(["participant:worg"]);
    expect(r.faits.at(-1)).toBe("Sauvegarde DEX DD 15 demandée à Brann.");
  });

  it("un PJ Paralysé rate d'office : ses dégâts s'appliquent, sans demande", async () => {
    const r = await jouer([ligne("brann", "Brann", { entity_id: "e-brann", conditions: ["paralyzed"] })]);
    if (!r.ok) throw new Error("refus");
    expect(r.demandes).toEqual([]);
    expect(r.effects).toEqual([{ action: "deal_damage", who: "participant:brann", amount: 28 }]);
  });

  it("V4-124 — à la table, l'état suit sa fiche : une variante où Paralysé ne fait plus rater la Dextérité laisse Brann sauvegarder", async () => {
    const { SRD_CONDITION_EFFECTS } = await import("@/src/core/rules/etats");
    variante = { paralyzed: { ...SRD_CONDITION_EFFECTS.paralyzed!, rolls: { saves: [{ abilities: ["str"], outcome: "fail" }] } } };
    const r = await jouer([ligne("brann", "Brann", { entity_id: "e-brann", conditions: ["paralyzed"] })]);
    if (!r.ok) throw new Error("refus");
    expect(r.demandes).toHaveLength(1);
    expect(r.effects).toEqual([]);
  });

  it("Sort intensifié : la première cible cochée sauvegarde avec le désavantage (un PJ : sa demande le dit)", async () => {
    demandeLeSort = { metamagie: { ids: ["heightened"] } };
    const r = await jouer([brann, worg]);
    if (!r.ok) throw new Error("refus");
    expect(r.demandes[0]).toMatchObject({ label: "Boule de feu · JS Dextérité DD 15 · désavantage", effect: { roll_mode: "disadvantage" } });
    expect(r.faits).toContain("Sort intensifié : Brann fait sa sauvegarde avec le désavantage.");
  });

  it("un état tenu par la concentration : posé sur le monstre qui rate, joint à la demande du PJ", async () => {
    tenir = true;
    naturels = [3, 19]; // Worg rate, Ogre réussit.
    const r = await jouer([worg, ogre, brann]);
    if (!r.ok) throw new Error("refus");
    expect(r.tenues.map((t) => t.participantId)).toEqual(["worg"]);
    expect(r.tenues[0]?.tenue).toMatchObject({ source_key: "fireball", payload: { conditions: ["prone"], concentration: true, repeatSave: { ability: "dex", dc: 15 } } });
    expect(r.demandes[0]?.effect.hold).toMatchObject({ payload: { conditions: ["prone"], concentration: true } });
  });

  it("Façonneur de sorts : la cible protégée réussit d'office, sans dégâts ni demande", async () => {
    naturels = [3];
    const r = await jouer([worg, brann], { ids: ["brann"], faconneur: { actif: true, ecole: "Evocation" }, modCharisme: 0 });
    if (!r.ok) throw new Error("refus");
    expect(r.demandes).toEqual([]);
    expect(r.effects.map((e) => ("who" in e ? e.who : null))).toEqual(["participant:worg"]);
    expect(r.faits[0]).toBe("Façonneur de sorts : Brann épargné·e·s (sauvegarde réussie d'office, aucun dégât).");
  });

  it("Sort prudent : seulement s'il est payé, et pas plus que le modificateur de Charisme", async () => {
    naturels = [3, 3];
    const sansPaiement = await jouer([worg, ogre], { ids: ["worg", "ogre"], faconneur: { actif: false, ecole: undefined }, modCharisme: 1 });
    if (!sansPaiement.ok) throw new Error("refus");
    expect(sansPaiement.effects).toHaveLength(2);
    demandeLeSort = { metamagie: { ids: ["careful"] } };
    naturels = [3];
    const paye = await jouer([worg, ogre], { ids: ["worg", "ogre"], faconneur: { actif: false, ecole: undefined }, modCharisme: 1 });
    if (!paye.ok) throw new Error("refus");
    expect(paye.effects.map((e) => ("who" in e ? e.who : null))).toEqual(["participant:ogre"]);
    expect(paye.faits).toContain("Sort prudent : Worg réussit d'office la sauvegarde, sans dégâts.");
  });

  it("une aptitude du lanceur impose l'échec ou le désavantage à chaque cible concernée (Mante de majesté, Embuscade magique)", async () => {
    naturels = [19];
    const r = await jouer([worg, ogre, brann], undefined, new Map([["worg", "fail" as const], ["brann", "disadvantage" as const]]));
    if (!r.ok) throw new Error("refus");
    expect(r.faits).toContain("Worg : sauvegarde ratée d'office, 28 dégâts.");
    expect(r.faits).toContain("Ogre : sauvegarde réussie, 14 dégâts.");
    expect(r.demandes[0]).toMatchObject({ cible: { id: "brann" }, effect: { roll_mode: "disadvantage" } });
  });
});
