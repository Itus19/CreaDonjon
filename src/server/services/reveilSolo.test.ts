import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { effectToRow } from "@/src/core/rules/durableEffects";
import { effetDEtatsDuSort } from "@/src/core/rules/npcSpells";
import { EMPTY_TURN_BUDGET } from "@/src/core/rules/turnBudget";

vi.mock("server-only", () => ({}));

type Ligne = { id: string; entity_id: string | null; label: string; is_ally: boolean; hp_current: number; pos_x: number | null; pos_y: number | null };
let lignes: Ligne[] = [];
let effets: unknown[] = [];
const depenses: unknown[] = [];
const expirations: unknown[] = [];

vi.mock("@/src/server/services/turnBudgetWrite", () => ({
  lireTourDuPj: async () => ({ combatId: "c1", ligne: lignes[0], lignes, usage: {}, budget: EMPTY_TURN_BUDGET, stamp: "1:0" }),
  depenserGesteSolo: async (_s: unknown, p: { cout: unknown }) => {
    depenses.push(p.cout);
    return { budget: EMPTY_TURN_BUDGET, over: false, neuf: true, lu: {} };
  },
}));
vi.mock("@/src/server/repos/activeEffects", () => ({ listFeatureEffectsForBearers: async () => effets }));
vi.mock("@/src/server/services/effectExpiry", () => ({
  expireFeatureEffects: async (_s: unknown, p: { events: unknown }) => {
    expirations.push(p.events);
    return [];
  },
}));

const { reveilSolo } = await import("./reveilSolo");
const supabase = {} as SupabaseClient<Database>;
const params = (text: string) => ({ campaignId: "camp", entityId: "pj", callerId: "u", text });

function endormi(ligneId: string, id: string) {
  const e = effetDEtatsDuSort({ sortKey: "sleep-breath", nom: "Sleep Breath", etats: ["unconscious"], concentration: false, repete: null, lanceurId: "d", porteur: `participant:${ligneId}`, round: 1 });
  return { ...effectToRow({ ...e, endsOn: [{ event: "damage_taken", subject: "bearer" }] }, "sleep-breath"), id, entity_id: null, combat_participant_id: ligneId };
}

beforeEach(() => {
  depenses.length = 0;
  expirations.length = 0;
  lignes = [
    { id: "l-pj", entity_id: "pj", label: "Ysolde", is_ally: true, hp_current: 20, pos_x: null, pos_y: null },
    { id: "l-brann", entity_id: "brann", label: "Brann", is_ally: true, hp_current: 12, pos_x: null, pos_y: null },
  ];
  effets = [endormi("l-brann", "e1")];
});

describe("V4-184 — secouer un allié endormi par un souffle (solo)", () => {
  it("« je secoue Brann » : l'action se paie, l'effet prend fin", async () => {
    const r = await reveilSolo(supabase, params("Je secoue Brann pour le réveiller"));
    expect(r?.fait).toBe("Ysolde secoue Brann, qui se réveille (action).");
    expect(depenses).toEqual([{ kind: "action" }]);
    expect(expirations).toEqual([[{ kind: "ended", effectInstanceIds: ["e1"] }]]);
  });

  it("trop loin sur le plan : rien ne se paie", async () => {
    lignes[0] = { ...lignes[0]!, pos_x: 0, pos_y: 0 };
    lignes[1] = { ...lignes[1]!, pos_x: 6, pos_y: 0 };
    const r = await reveilSolo(supabase, params("je réveille Brann"));
    expect(r?.fait).toContain("trop loin");
    expect(depenses).toEqual([]);
  });

  it("personne d'endormi, ou une autre phrase : null", async () => {
    effets = [];
    expect(await reveilSolo(supabase, params("je secoue Brann"))).toBeNull();
    expect(await reveilSolo(supabase, params("j'attaque le dragon"))).toBeNull();
  });

  it("V4-195 — Motif hypnotique : la fin `shaken` se secoue aussi, sans endormir", async () => {
    const e = effetDEtatsDuSort({ sortKey: "hypnotic-pattern", nom: "Motif hypnotique", etats: ["charmed", "incapacitated"], concentration: true, repete: null, lanceurId: "d", porteur: "participant:l-brann", round: 1 });
    effets = [{ ...effectToRow({ ...e, endsOn: [{ event: "damage_taken", subject: "bearer" }, { event: "shaken" }] }, "hypnotic-pattern"), id: "e2", entity_id: null, combat_participant_id: "l-brann" }];
    const r = await reveilSolo(supabase, params("je secoue Brann"));
    expect(r?.fait).toBe("Ysolde secoue Brann, qui sort de son hébétude (action).");
    expect(expirations).toEqual([[{ kind: "ended", effectInstanceIds: ["e2"] }]]);
  });

  it("un Charmé que rien ne secoue (sans la fin `shaken`) : null", async () => {
    const e = effetDEtatsDuSort({ sortKey: "charm-person", nom: "Charme-personne", etats: ["charmed"], concentration: false, repete: null, lanceurId: "d", porteur: "participant:l-brann", round: 1 });
    effets = [{ ...effectToRow({ ...e, endsOn: [{ event: "damage_taken", subject: "bearer" }] }, "charm-person"), id: "e3", entity_id: null, combat_participant_id: "l-brann" }];
    expect(await reveilSolo(supabase, params("je secoue Brann"))).toBeNull();
  });
});
