import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { effectToRow, instantiateDurableEffect } from "@/src/core/rules/durableEffects";
import type { DurableEffect } from "@/src/core/schemas/rule-blocks/playable";

/**
 * V4-114 (esquisses solo A + table A) — la conduite imposée à la bascule : le
 * d10 de Confusion tiré par le serveur et rangé sur l'effet, relu par le
 * bandeau du personnage ; le geste qui prend le tour ; les attaques refusées.
 */

vi.mock("server-only", () => ({}));
let rows: { id: string; label: string; entity_id: string | null; combat_participant_id: string | null; source_key: string; modifiers: unknown; duration: unknown; payload: unknown }[] = [];
const ecrits: { id: string; payload: unknown }[] = [];
const journal: unknown[] = [];
vi.mock("@/src/server/repos/activeEffects", () => ({
  listFeatureEffectsForBearers: async () => rows,
  updateFeatureEffect: async (_s: unknown, id: string, p: { payload: unknown }) => {
    ecrits.push({ id, payload: p.payload });
  },
}));
vi.mock("@/src/server/repos/sessions", () => ({ insertSessionEvent: async (_s: unknown, p: unknown) => journal.push(p), nextEventSeq: async () => 1 }));
vi.mock("@/src/server/services/sessions", () => ({ getOrOpenSessionForCampaign: async () => "s1" }));
/** V4-180 : les attaques d'opportunité demandées, et ce qu'elles rendent. */
const opportunites: { depart: unknown; pcEntityId: string }[] = [];
vi.mock("@/src/server/services/opportunite", () => ({
  opportunitesContreLePj: async (_s: unknown, p: { depart: unknown; pcEntityId: string }) => {
    opportunites.push(p);
    return ["Le gobelin frappe Ysolde qui s'en va : 5 dégâts."];
  },
}));
let pas: { point: { x: number; y: number }; metres: number; reached: boolean; reste: number } | null = null;
vi.mock("@/src/server/services/scenePlan", () => ({ pasDuPjEnCombat: async () => pas }));
vi.mock("@/src/core/rules/planPaths", () => ({ walkPath: (_p: unknown, a: unknown, b: unknown) => [a, b] }));
vi.mock("@/src/server/services/turnBudgetWrite", () => ({ lireTourDuPj: async () => null }));
let des: number[] = [];
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: (max: number) => Math.min(max - 1, (des.shift() ?? 1) - 1) } }));

const { attaqueInterditeParLaConduite, gesteImposeDuPj, lireConduiteDuPj, phraseObeir, tirerLaConduiteALaBascule } = await import("./conduiteALaBascule");
const supabase = {} as SupabaseClient<Database>;

type Ligne = Parameters<typeof tirerLaConduiteALaBascule>[1]["entrant"];
const ligne = (id: string, label: string, isAlly: boolean, entity: string | null): Ligne => ({ id, label, is_ally: isAlly, entity_id: entity, hp_current: 10, pos_x: null, pos_y: null }) as unknown as Ligne;
const ysolde = ligne("p-pj", "Ysolde", true, "pj");
const brug = ligne("p-brug", "Brug", true, "brug");
const mage = ligne("p-mage", "le mage", false, "mage");
const lignes = [ysolde, brug, mage];

const CONFUSION: DurableEffect = {
  id: "confusion",
  label: { fr: "Confusion" },
  conditions: [],
  modifiers: [],
  duration: { unit: "minute", amount: 1 },
  concentration: true,
  ends_on: [],
  token: null,
  conduct: { table: { die: 10, entries: [{ from: 1, to: 1, order: "wander" }, { from: 2, to: 6, order: "halt" }, { from: 7, to: 8, order: "attack_random" }, { from: 9, to: 10, order: "free" }] } },
};
const sur = (def: DurableEffect, label: string, extra: Record<string, unknown> = {}) => {
  const e = instantiateDurableEffect(def, { bearer: "pj", source: "participant:p-mage", activationId: "x", round: 1, currentTurn: null });
  return { id: `eff-${def.id}`, entity_id: "pj", combat_participant_id: null, ...effectToRow({ ...e, label, ...extra }, def.id) };
};

beforeEach(() => {
  rows = [];
  ecrits.length = 0;
  journal.length = 0;
  opportunites.length = 0;
  pas = null;
  des = [];
});

describe("tirerLaConduiteALaBascule — table A", () => {
  it("Confusion : le d10 tombe une fois, il est rangé sur l'effet et écrit au Journal", async () => {
    rows = [sur(CONFUSION, "Confusion")];
    des = [4];
    const faits = await tirerLaConduiteALaBascule(supabase, { campaignId: "c", stamp: "2:0", lignes, entrant: ysolde, isPc: true, callerId: "u", journal: true });
    expect(faits).toEqual(["Ysolde, sous Confusion (d10 : 4), ne bouge pas et ne fait rien de son tour."]);
    expect((ecrits[0]!.payload as { tirage?: unknown }).tirage).toEqual({ stamp: "2:0", roll: 4, die: 10, order: "halt", geste: { kind: "halt" } });
    expect(journal).toHaveLength(1);
  });
  it("déjà tiré pour ce tour : rien de plus", async () => {
    rows = [sur(CONFUSION, "Confusion", { tirage: { stamp: "2:0", roll: 4, die: 10, order: "halt", geste: { kind: "halt" } } })];
    expect(await tirerLaConduiteALaBascule(supabase, { campaignId: "c", stamp: "2:0", lignes, entrant: ysolde, isPc: true, callerId: "u", journal: true })).toEqual([]);
    expect(ecrits).toHaveLength(0);
  });
});

describe("le bandeau et le tour du personnage — solo A", () => {
  it("Confusion 7 : bandeau, attaque posée dans le champ, autre cible refusée", async () => {
    rows = [sur(CONFUSION, "Confusion", { tirage: { stamp: "2:0", roll: 7, die: 10, order: "attack_random", geste: { kind: "attack_random", targetId: "p-brug" } } })];
    const c = (await lireConduiteDuPj(supabase, { campaignId: "c", ligne: ysolde, lignes, stamp: "2:0" }))!;
    expect(c.bandeau).toEqual({ titre: "Confusion : d10 = 7", consigne: "Tu ne bouges pas, et tu frappes au hasard une créature à ton contact : Brug." });
    expect(phraseObeir(c)).toEqual({ phrase: "J'attaque Brug", jouer: false });
    expect(attaqueInterditeParLaConduite(c, mage)).toBe("Confusion : ce tour, tu ne peux frapper que Brug.");
    expect(attaqueInterditeParLaConduite(c, brug)).toBeNull();
  });
  it("Injonction « À terre » : le geste prend le tour, À terre posé", async () => {
    const def: DurableEffect = { ...CONFUSION, id: "command-grovel", concentration: false, conduct: { order: "grovel" } };
    rows = [sur(def, "Injonction")];
    const c = (await lireConduiteDuPj(supabase, { campaignId: "c", ligne: ysolde, lignes, stamp: "2:0" }))!;
    expect(phraseObeir(c)).toEqual({ phrase: "J'obéis.", jouer: true });
    const g = await gesteImposeDuPj(supabase, { campaignId: "c", combatId: "k", callerId: "u", locale: "fr", nom: "Ysolde", conduite: c, ligne: ysolde, lignes, vitesseMetres: 9, plan: null });
    expect(g?.facts[0]).toBe("Ysolde obéit à l'ordre « À terre » du mage et se jette à terre ; son tour s'arrête là.");
    expect(g?.effects).toEqual([{ action: "apply_condition", who: "pj", key: "prone" }]);
  });
  it("« Fuis » sans plan : la source s'éloigne d'une zone", async () => {
    const def: DurableEffect = { ...CONFUSION, id: "command-flee", concentration: false, conduct: { order: "flee" } };
    rows = [sur(def, "Injonction")];
    const c = (await lireConduiteDuPj(supabase, { campaignId: "c", ligne: ysolde, lignes, stamp: "2:0" }))!;
    const g = await gesteImposeDuPj(supabase, { campaignId: "c", combatId: "k", callerId: "u", locale: "fr", nom: "Ysolde", conduite: c, ligne: ysolde, lignes, vitesseMetres: 9, plan: null });
    expect(g?.zonesForcees).toEqual({ mage: "far" });
    expect(opportunites).toHaveLength(0);
  });
  it("V4-180 : « Fuis » sans plan quitte aussi le contact des autres, qui frappent en opportunité", async () => {
    const def: DurableEffect = { ...CONFUSION, id: "command-flee", concentration: false, conduct: { order: "flee" } };
    rows = [sur(def, "Injonction")];
    const c = (await lireConduiteDuPj(supabase, { campaignId: "c", ligne: ysolde, lignes, stamp: "2:0" }))!;
    const zones = new Map([["mage", "engaged" as const], ["gobelin", "engaged" as const], ["brug", "near" as const]]);
    const g = await gesteImposeDuPj(supabase, { campaignId: "c", combatId: "k", callerId: "u", locale: "fr", nom: "Ysolde", conduite: c, ligne: ysolde, lignes, vitesseMetres: 9, plan: null, zones });
    expect(g?.zonesForcees).toEqual({ mage: "far", gobelin: "near" });
    expect(opportunites[0]).toMatchObject({ pcEntityId: "pj", depart: { kind: "zones", avant: zones, apres: new Map([["mage", "far"], ["gobelin", "near"], ["brug", "near"]]) } });
    expect(g?.facts).toContain("Le gobelin frappe Ysolde qui s'en va : 5 dégâts.");
  });
  it("Suggestion « Cesse le combat » : le tour reste libre, l'attaque du camp du mage est refusée", async () => {
    const def: DurableEffect = { ...CONFUSION, id: "suggestion-no_attack", conduct: { order: "no_attack" } };
    rows = [sur(def, "Suggestion")];
    const c = (await lireConduiteDuPj(supabase, { campaignId: "c", ligne: ysolde, lignes, stamp: "2:0" }))!;
    expect(phraseObeir(c)).toBeNull();
    expect(attaqueInterditeParLaConduite(c, mage)).toBe("Suggestion : tu n'attaques ni le mage ni ses alliés.");
    expect(attaqueInterditeParLaConduite(c, brug)).toBeNull();
  });
});

describe("V4-180 — l'errance du personnage sur le plan", () => {
  it("son pas dépense son mouvement, et quitter l'allonge d'un ennemi lui vaut une attaque d'opportunité", async () => {
    const posee = (l: Ligne, x: number, y: number) => ({ ...l, pos_x: x, pos_y: y }) as Ligne;
    const ici = [posee(ysolde, 5, 5), posee(brug, 7, 5), posee(mage, 5, 6.5)];
    rows = [sur(CONFUSION, "Confusion", { tirage: { stamp: "2:0", roll: 1, die: 10, order: "wander", geste: { kind: "wander", direction: "north" } } })];
    const c = (await lireConduiteDuPj(supabase, { campaignId: "c", ligne: ici[0]!, lignes: ici, stamp: "2:0" }))!;
    pas = { point: { x: 5, y: -4 }, metres: 9, reached: true, reste: 0 };
    const g = await gesteImposeDuPj(supabase, { campaignId: "c", combatId: "k", callerId: "u", locale: "fr", nom: "Ysolde", conduite: c, ligne: ici[0]!, lignes: ici, vitesseMetres: 9, plan: {} as never });
    expect(g?.facts).toContain("Ysolde parcourt 9 m.");
    expect(opportunites[0]).toMatchObject({ pcEntityId: "pj", depart: { kind: "plan", avant: { x: 5, y: 5 }, apres: { x: 5, y: -4 } } });
    expect(g?.facts).toContain("Le gobelin frappe Ysolde qui s'en va : 5 dégâts.");
  });
});

describe("V4-180 — « Lâche » au personnage", () => {
  it("ce qu'il tient tombe à ses pieds ; l'appelant le déséquipe", async () => {
    const def: DurableEffect = { ...CONFUSION, id: "command-drop", concentration: false, conduct: { order: "drop" } };
    rows = [sur(def, "Injonction")];
    const c = (await lireConduiteDuPj(supabase, { campaignId: "c", ligne: ysolde, lignes, stamp: "2:0" }))!;
    const g = await gesteImposeDuPj(supabase, { campaignId: "c", combatId: "k", callerId: "u", locale: "fr", nom: "Ysolde", conduite: c, ligne: ysolde, lignes, vitesseMetres: 9, plan: null, tenus: [{ id: "i1", nom: "Épée longue" }, { id: "i2", nom: "Torche" }] });
    expect(g?.facts[1]).toBe("Ysolde lâche Épée longue, Torche, qui tombent à ses pieds.");
    expect(g?.lache).toEqual([{ id: "i1", nom: "Épée longue" }, { id: "i2", nom: "Torche" }]);
  });
  it("les mains vides : rien à lâcher", async () => {
    const def: DurableEffect = { ...CONFUSION, id: "command-drop", concentration: false, conduct: { order: "drop" } };
    rows = [sur(def, "Injonction")];
    const c = (await lireConduiteDuPj(supabase, { campaignId: "c", ligne: ysolde, lignes, stamp: "2:0" }))!;
    const g = await gesteImposeDuPj(supabase, { campaignId: "c", combatId: "k", callerId: "u", locale: "fr", nom: "Ysolde", conduite: c, ligne: ysolde, lignes, vitesseMetres: 9, plan: null });
    expect(g?.facts[1]).toBe("Ysolde n'a rien en main à lâcher.");
    expect(g?.lache).toBeUndefined();
  });
});
