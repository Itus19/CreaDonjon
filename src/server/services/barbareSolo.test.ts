import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { PendingRequest } from "@/src/core/schemas/runtimeState";
import type { CharacterActionContext } from "@/src/server/services/characterActions";

/**
 * V4-130 — la Témérité, le Coup brutal et la Frénésie dans le tour solo. La
 * base est simulée : le compte du tour du personnage (sa date, ses usages),
 * l'activation de la Témérité, la ligne de la cible et la poussée.
 */

vi.mock("server-only", () => ({}));

let once: Record<string, string> = {};
const ecritures: unknown[] = [];
const activations: unknown[] = [];
const poussees: unknown[] = [];
let etatsCible: string[] = [];
let activation: { applied: { bearer: string; label: string }[]; changes: string[] } = { applied: [], changes: [] };

vi.mock("@/src/server/services/turnBudgetWrite", () => ({
  lireTourDuPj: async () => ({ ligne: { id: "p-pj", label: "Brunhild" }, usage: { reaction_at: null, once }, budget: { at: "2:0", action: 1, bonus: 0, attacks: 0, extraNotMagic: 0, gestures: 1 }, stamp: "2:0" }),
  daterPourLeTour: async (_s: unknown, p: { cles: string[] }) => {
    ecritures.push(p.cles);
    return true;
  },
}));
vi.mock("@/src/server/repos/combats", () => ({
  getCombatParticipantById: async () => ({ id: "p-garde", conditions: etatsCible }),
}));
vi.mock("@/src/server/services/featureActivation", () => ({
  activateFeature: async (_s: unknown, p: unknown) => {
    activations.push(p);
    return { ok: true, ...activation, used: {}, overBudget: false, targets: [] };
  },
}));
vi.mock("@/src/server/services/permissions", () => ({ isWorldAdmin: async () => true }));
vi.mock("@/src/server/services/actorNumbers", () => ({ actorNumbersFor: () => ({ "column.class_specific_rage_damage_bonus": 3 }) }));
vi.mock("@/src/server/services/soloBottes", () => ({
  pousser: async (_s: unknown, p: unknown) => {
    poussees.push(p);
    return { facts: ["Poussée : le garde est repoussé de 4,5 m."], zone: { entityId: "garde", zone: "near" } };
  },
}));

vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: (max: number) => max - 1 } }));

const { barbareALaPose, barbareALaTouche, rageSolo } = await import("./barbareSolo");
const { barbareAvantLeJet, barbareAuxDegatsDeLaTable } = await import("./barbareAuJet");
const supabase = {} as SupabaseClient<Database>;

const ctx = (aptitudes: string[], effets: { ruleKey: string; effectId: string }[] = [], arme: { properties: string[]; isRanged: boolean } = { properties: [], isRanged: false }) =>
  ({
    entityId: "pj",
    worldId: "w",
    sheet: { features: aptitudes.map((key) => ({ key })), abilities: { str: { mod: 4 }, dex: { mod: 1 }, cha: { mod: 0 } }, proficiencyBonus: 4 },
    activeEffects: effets,
    inventoryData: { items: [{ id: "hache", ref: { kind: "rule", key: "greataxe" } }] },
    weaponByKey: { greataxe: { ...arme, damageType: "slashing" } },
  }) as unknown as CharacterActionContext;
const BARBARE_9 = ["barbarian-rage", "barbarian-reckless-attack", "barbarian-brutal-strike"];
const TEMERAIRE = { ruleKey: "barbarian-reckless-attack", effectId: "reckless" };
const EN_RAGE = { ruleKey: "barbarian-rage", effectId: "rage" };
const poser = (c: CharacterActionContext, text: string, avantageActuel: "normal" | "advantage" | "disadvantage" = "normal") =>
  barbareALaPose(supabase, { ctx: c, campaignId: "camp", callerId: "u", locale: "fr", text, itemId: "hache", avantageActuel });
const pending = (coups?: string[]) =>
  ({ action_id: "hache", target_id: "participant:p-garde", combat_ref: { attacker: "p-pj", target: "p-garde", round: 2 }, ...(coups ? { brutal_strikes: coups } : {}) }) as unknown as PendingRequest;

beforeEach(() => {
  once = {};
  ecritures.length = 0;
  activations.length = 0;
  poussees.length = 0;
  etatsCible = [];
  activation = { applied: [], changes: [] };
});

describe("V4-130 — Témérité à la pose", () => {
  it("« sans retenue » à la première attaque de Force : la Témérité est jouée, avec l'avantage", async () => {
    const r = await poser(ctx(BARBARE_9), "je frappe le garde sans retenue");
    expect(activations).toHaveLength(1);
    expect(activations[0]).toMatchObject({ ruleKey: "barbarian-reckless-attack", activationId: "reckless", skipBudget: true });
    expect(r?.avantage).toBe("advantage");
    expect(r?.forcerNormal).toBe(false);
  });

  it("après une première attaque ce tour : écartée, rien n'est joué", async () => {
    once = { "attaque:premiere": "2:0" };
    const r = await poser(ctx(BARBARE_9), "je frappe témérairement");
    expect(activations).toHaveLength(0);
    expect(r?.notes).toEqual(["Témérité écartée : seulement à la première attaque du tour"]);
  });

  it("une arme de finesse maniée en Dextérité : écartée", async () => {
    const c = { ...ctx(BARBARE_9), sheet: { features: BARBARE_9.map((key) => ({ key })), abilities: { str: { mod: 0 }, dex: { mod: 4 }, cha: { mod: 0 } }, proficiencyBonus: 4 } } as unknown as CharacterActionContext;
    (c.weaponByKey as Record<string, unknown>).greataxe = { properties: ["finesse"], isRanged: false };
    const r = await poser(c, "je frappe sans retenue");
    expect(activations).toHaveLength(0);
    expect(r?.notes[0]).toContain("Force");
  });

  it("sans Témérité sur la fiche : rien n'est lu", async () => {
    expect(await poser(ctx(["barbarian-rage"]), "je frappe sans retenue")).toBeNull();
  });
});

describe("V4-130 — Coup brutal à la pose", () => {
  it("téméraire ce tour, « coup brutal au jarret » : choisi, l'avantage renoncé, l'usage du tour daté", async () => {
    const r = await poser(ctx(BARBARE_9, [TEMERAIRE]), "un coup brutal au jarret");
    expect(r?.coups).toEqual(["hamstring"]);
    expect(r?.forcerNormal).toBe(true);
    expect(ecritures).toEqual([["coup-brutal"]]);
  });

  it("Témérité et Coup brutal dans la même phrase", async () => {
    const r = await poser(ctx(BARBARE_9), "sans retenue, un coup brutal pour le repousser");
    expect(activations).toHaveLength(1);
    expect(r?.coups).toEqual(["forceful"]);
    expect(r?.forcerNormal).toBe(true);
  });

  it("sans Témérité : écarté", async () => {
    const r = await poser(ctx(BARBARE_9), "un coup brutal au jarret");
    expect(r?.coups).toEqual([]);
    expect(r?.notes).toEqual(["Coup brutal écarté : il faut la Témérité ce tour-ci"]);
  });

  it("déjà fait ce tour : écarté", async () => {
    once = { "coup-brutal": "2:0" };
    const r = await poser(ctx(BARBARE_9, [TEMERAIRE]), "encore un coup brutal");
    expect(r?.notes).toEqual(["Coup brutal écarté : un seul par tour"]);
  });

  it("un désavantage d'ailleurs : écarté", async () => {
    const r = await poser(ctx(BARBARE_9, [TEMERAIRE]), "un coup brutal", "disadvantage");
    expect(r?.notes).toEqual(["Coup brutal écarté : le jet a déjà un désavantage"]);
  });
});

describe("V4-130 — à la touche", () => {
  it("Coup au jarret : la marque sur la cible, 1d10 de plus", async () => {
    const r = await barbareALaTouche(supabase, { ctx: ctx(BARBARE_9, [TEMERAIRE]), campaignId: "camp", pending: pending(["hamstring"]) });
    expect(r.effects).toEqual([{ action: "apply_condition", who: "participant:p-garde", key: "botte:hamstring:p-pj:2" }]);
    expect(r.des).toEqual([{ count: 1, faces: 10, label: "Coup brutal" }]);
  });

  it("Coup appuyé : la cible repoussée de 4,5 m", async () => {
    const r = await barbareALaTouche(supabase, { ctx: ctx(BARBARE_9, [TEMERAIRE]), campaignId: "camp", pending: pending(["forceful"]) });
    expect(poussees).toEqual([{ campaignId: "camp", attaquantId: "p-pj", cibleId: "p-garde", metres: 4.5 }]);
    expect(r.facts).toContain("Coup appuyé : le garde est repoussé de 4,5 m.");
    expect(r.zone).toEqual({ entityId: "garde", zone: "near" });
  });

  it("Frénésie : en Rage et téméraire, autant de d6 que le bonus de Rage, une fois par tour", async () => {
    const c = ctx([...BARBARE_9, "berserker-frenzy"], [TEMERAIRE, EN_RAGE]);
    const r = await barbareALaTouche(supabase, { ctx: c, campaignId: "camp", pending: pending() });
    expect(r.des).toEqual([{ count: 3, faces: 6, label: "Frénésie" }]);
    once = { frenesie: "2:0" };
    const encore = await barbareALaTouche(supabase, { ctx: c, campaignId: "camp", pending: pending() });
    expect(encore.des).toEqual([]);
  });

  it("Frénésie sans Rage : rien", async () => {
    const r = await barbareALaTouche(supabase, { ctx: ctx([...BARBARE_9, "berserker-frenzy"], [TEMERAIRE]), campaignId: "camp", pending: pending() });
    expect(r.des).toEqual([]);
  });
});

describe("V4-130 — entrer en Rage ou la prolonger par la phrase", () => {
  const rager = (text: string, aptitudes = BARBARE_9) => rageSolo(supabase, { ctx: ctx(aptitudes), campaignId: "camp", callerId: "u", locale: "fr", text });

  it("« j'entre en rage » : l'activation de la fiche, payée sur le compte du tour", async () => {
    activation = { applied: [{ bearer: "pj", label: "Rage" }], changes: [] };
    const r = await rager("j'entre en rage");
    expect(activations[0]).toMatchObject({ ruleKey: "barbarian-rage", activationId: "rage" });
    expect(activations[0]).not.toHaveProperty("skipBudget");
    expect(r?.fait).toBe("Brunhild entre en Rage (action Bonus).");
    expect(r?.geste.neuf).toBe(false);
  });

  it("« je garde ma rage » : la Rage active est prolongée", async () => {
    activation = { applied: [], changes: ["La Rage est prolongée jusqu'à la fin du prochain tour."] };
    const r = await rager("je garde ma rage");
    expect(r?.fait).toBe("Brunhild : La Rage est prolongée jusqu'à la fin du prochain tour.");
  });

  it("sans Rage sur la fiche, ou sans phrase qui la nomme : rien", async () => {
    expect(await rager("j'entre en rage", ["fighter-second-wind"])).toBeNull();
    expect(await rager("je frappe le garde")).toBeNull();
    expect(activations).toHaveLength(0);
  });
});

describe("V4-130 — à la table (esquisses A et B)", () => {
  const cible = { key: "participant:p-garde", participantId: "p-garde", label: "le garde", etats: [] };
  const degats = (c: CharacterActionContext, effetsChoisis: ("forceful" | "hamstring" | "staggering" | "sundering")[], critique = false) =>
    barbareAuxDegatsDeLaTable(supabase, { ctx: c, campaignId: "camp", callerIsGm: true, itemId: "hache", effetsChoisis, critique, cible, round: 2 });

  it("pastille Témérité sans activation fournie : rien n'est joué, la raison est dite", async () => {
    const r = await barbareAvantLeJet(supabase, { ctx: ctx(BARBARE_9), campaignId: "camp", callerIsGm: true, itemId: "hache", avantageActuel: "normal", temerite: true, coupBrutal: null });
    expect(r?.avantage).toBe("normal");
    expect(r?.notes[0]).toContain("Témérité non jouée");
  });

  it("pastille Coup brutal : l'avantage est renoncé avant le d20, l'effet se choisira aux dégâts", async () => {
    const r = await barbareAvantLeJet(supabase, { ctx: ctx(BARBARE_9, [TEMERAIRE]), campaignId: "camp", callerIsGm: true, itemId: "hache", avantageActuel: "advantage", temerite: false, coupBrutal: [] });
    expect(r?.forcerNormal).toBe(true);
    expect(ecritures).toEqual([["coup-brutal"]]);
  });

  it("aux dégâts : le Coup brutal pris ce tour lance son d10 (doublé au critique) et pose la marque choisie, une seule fois", async () => {
    once = { "coup-brutal": "2:0" };
    const r = await degats(ctx(BARBARE_9, [TEMERAIRE]), ["hamstring"], true);
    expect(r?.jets[0]?.expression).toContain("2d10");
    expect(r?.jets[0]?.total).toBe(20);
    expect(r?.bonus).toBe(r?.jets[0]?.total);
    expect(r?.effects.length).toBeGreaterThan(0);
    expect(ecritures).toEqual([["coup-brutal:joue"]]);
    once = { "coup-brutal": "2:0", "coup-brutal:joue": "2:0" };
    expect(await degats(ctx(BARBARE_9, [TEMERAIRE]), ["hamstring"])).toBeNull();
  });

  it("aux dégâts sans Coup brutal pris ce tour : rien", async () => {
    expect(await degats(ctx(BARBARE_9, [TEMERAIRE]), ["hamstring"])).toBeNull();
  });
});
