import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { CharacterActionContext } from "@/src/server/services/characterActions";

/**
 * V4-134 — Source de magie par la phrase, dans le tour solo. La base est
 * simulée : l'état de jeu (emplacements et points dépensés), le compte du
 * tour et la dépense de l'action Bonus.
 */

vi.mock("server-only", () => ({}));

let etat: { spell_slots_used: Record<string, number>; resources: Record<string, number> } = { spell_slots_used: {}, resources: {} };
const ecrits: { patch: unknown; note: string }[] = [];
const depenses: unknown[] = [];

vi.mock("@/src/server/services/runtimeState", () => ({
  getEntityRuntimeState: async () => etat,
  applyRuntimeStateChange: async (_s: unknown, p: { patch: unknown; note: string }) => {
    ecrits.push(p);
    return etat;
  },
}));
vi.mock("@/src/server/services/sessions", () => ({ getOrOpenSessionForCampaign: async () => null }));
const budget = { at: "2:0", action: 0, bonus: 0, attacks: 0, extraNotMagic: 0, gestures: 0 };
const lu = { combatId: "c", ligne: { id: "p-pj", label: "Ysolde" }, lignes: [], usage: { reaction_at: null, once: {} }, budget, stamp: "2:0" };
vi.mock("@/src/server/services/turnBudgetWrite", () => ({
  lireTourDuPj: async () => lu,
  depenserGesteSolo: async (_s: unknown, p: unknown) => {
    depenses.push(p);
    return { budget: { ...budget, bonus: 1 }, over: false, neuf: false, lu };
  },
}));

const { sourceDeMagieSolo, sourceDeMagieDeLaFiche } = await import("./sourceDeMagie");
const supabase = {} as SupabaseClient<Database>;

function ctx(niveau: number, points: number): CharacterActionContext {
  return {
    entityId: "e-ys",
    entityName: "Ysolde",
    sheet: {
      features: [{ key: "sorcerer-font-of-magic" }],
      resources: [{ key: "sorcery-points", max: points }],
      spellcasting: { slots: { 1: 4, 2: 3, 3: 2 } },
      attacksPerAction: 1,
    },
    characterData: { classes: [{ class: { kind: "rule", key: "sorcerer" }, level: niveau }] },
  } as unknown as CharacterActionContext;
}

beforeEach(() => {
  etat = { spell_slots_used: {}, resources: {} };
  ecrits.length = 0;
  depenses.length = 0;
});

describe("Source de magie dans le tour solo", () => {
  it("ne lit rien sans l'aptitude ni sans demande", async () => {
    const sans = { ...ctx(5, 5), sheet: { ...ctx(5, 5).sheet, features: [] } } as unknown as CharacterActionContext;
    expect(await sourceDeMagieSolo(supabase, { ctx: sans, campaignId: "c", callerId: "u", text: "je convertis un emplacement du niveau 2 en points", enCombat: false })).toBeNull();
    expect(await sourceDeMagieSolo(supabase, { ctx: ctx(5, 5), campaignId: "c", callerId: "u", text: "je lance un trait de feu", enCombat: false })).toBeNull();
  });

  it("convertit un emplacement en points, sans action, hors combat", async () => {
    etat = { spell_slots_used: {}, resources: { "sorcery-points": 4 } };
    const r = await sourceDeMagieSolo(supabase, { ctx: ctx(5, 5), campaignId: "c", callerId: "u", text: "je convertis un emplacement du niveau 2 en points de sorcellerie", enCombat: false });
    expect(r?.geste).toBeNull();
    expect(r?.fait).toContain("niveau 2 en 2 points");
    expect(ecrits[0]?.patch).toEqual({ spell_slots_used: { "2": 1 }, resources: { "sorcery-points": 2 } });
  });

  it("en combat, la conversion ne coûte rien ; la création coûte l'action Bonus", async () => {
    etat = { spell_slots_used: {}, resources: { "sorcery-points": 3 } };
    const conv = await sourceDeMagieSolo(supabase, { ctx: ctx(5, 5), campaignId: "c", callerId: "u", text: "je convertis un emplacement en points", enCombat: true });
    expect(depenses).toHaveLength(0);
    expect(conv?.geste?.budget.bonus).toBe(0);
    expect(ecrits[0]?.patch).toEqual({ spell_slots_used: { "1": 1 }, resources: { "sorcery-points": 2 } });

    etat = { spell_slots_used: { "3": 2 }, resources: {} };
    const cree = await sourceDeMagieSolo(supabase, { ctx: ctx(5, 5), campaignId: "c", callerId: "u", text: "je crée un emplacement du niveau 3", enCombat: true });
    expect(depenses).toHaveLength(1);
    expect(cree?.fait).toContain("(action Bonus)");
    expect(ecrits[1]?.patch).toEqual({ spell_slots_used: { "3": 1 }, resources: { "sorcery-points": 5 } });
  });

  it("refuse sans assez de points ni de niveau, sans rien écrire ni payer", async () => {
    etat = { spell_slots_used: {}, resources: { "sorcery-points": 4 } };
    const pauvre = await sourceDeMagieSolo(supabase, { ctx: ctx(5, 5), campaignId: "c", callerId: "u", text: "je crée un emplacement du niveau 2", enCombat: true });
    expect(pauvre?.fait).toContain("pas assez de points");
    const jeune = await sourceDeMagieSolo(supabase, { ctx: ctx(3, 3), campaignId: "c", callerId: "u", text: "je crée un emplacement du niveau 3", enCombat: false });
    expect(jeune?.fait).toContain("pas encore le niveau");
    expect(ecrits).toHaveLength(0);
    expect(depenses).toHaveLength(0);
  });
});

describe("Source de magie depuis l'onglet Magie (esquisse A)", () => {
  it("hors combat, la création ne paie rien et ne parle pas d'action Bonus", async () => {
    const r = await sourceDeMagieDeLaFiche(supabase, { ctx: ctx(5, 5), campaignId: "c", callerId: "u", demande: { mode: "creer", niveau: 2 }, payerBonus: async () => null });
    expect(r.ok).toBe(true);
    expect(r.fait).not.toContain("action Bonus");
    expect(ecrits[0]?.patch).toEqual({ spell_slots_used: { "2": -1 }, resources: { "sorcery-points": 3 } });
  });
  it("en combat, un état qui interdit l'action Bonus n'écrit rien", async () => {
    const r = await sourceDeMagieDeLaFiche(supabase, { ctx: ctx(5, 5), campaignId: "c", callerId: "u", demande: { mode: "creer", niveau: 1 }, payerBonus: async () => false });
    expect(r.ok).toBe(false);
    expect(ecrits).toHaveLength(0);
  });
  it("la conversion ne paie jamais l'action Bonus", async () => {
    etat = { spell_slots_used: {}, resources: { "sorcery-points": 5 } };
    let paye = false;
    const r = await sourceDeMagieDeLaFiche(supabase, { ctx: ctx(5, 5), campaignId: "c", callerId: "u", demande: { mode: "convertir", niveau: 3 }, payerBonus: async () => (paye = true) });
    expect(r.ok).toBe(true);
    expect(paye).toBe(false);
  });
});
