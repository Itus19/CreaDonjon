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
vi.mock("@/src/server/services/combatPositions", () => ({ moveParticipant: async () => ({ ok: true }) }));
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
