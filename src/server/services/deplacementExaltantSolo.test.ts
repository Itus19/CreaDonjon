import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CombatParticipantRow, CombatRow } from "@/src/server/repos/combats";
import type { CharacterActionContext } from "@/src/server/services/characterActions";

/**
 * V4-197 (Déplacement exaltant joué d'office, Frappes agiles esquisse A) — en solo, sans plan : le personnage
 * s'écarte ; s'il frappe à mains nues en dépensant l'Inspiration, il frappe d'abord l'ennemi au contact.
 * Données inventées.
 */

vi.mock("server-only", () => ({}));
const frappes: unknown[] = [];
vi.mock("@/src/server/services/jetDuPjEnReaction", () => ({
  jetAuPassageDuPj: async (_s: unknown, p: unknown) => {
    frappes.push(p);
    return { phrase: "Ysolde frappe l'orc : touché. Dégâts : 7.", degats: 7 };
  },
}));
vi.mock("@/src/server/services/runtimeState", () => ({ getEntityRuntimeState: async () => ({ resources: {} }), applyRuntimeStateChange: async () => undefined }));
vi.mock("@/src/server/services/sessions", () => ({ getOrOpenSessionForCampaign: async () => "s" }));
vi.mock("@/src/server/services/reactionDuParticipant", () => ({
  depenserReaction: async () => undefined,
  usageDe: () => ({ reaction_at: null, once: {} }),
}));

const { dansePnjFinissant } = await import("./deplacementExaltantSolo");

const activation = {
  label: { fr: "Danse" },
  cost: { action: "reaction", resources: [{ key: "bardic_inspiration", amount: { op: "num", value: 1 } }] },
  trigger: { on: "event", event: "turn_ended", subject: "enemy", range: { value: 1.5, unit: "m" } },
  event_operations: [{ op: "half_move", allies_within_m: 9 }],
};
const fiche = (agileStrikes: boolean) =>
  ({
    entityId: "ent-ysolde",
    sheet: { features: [{ key: "danse", activation: { activations: [activation] } }], resources: [{ key: "bardic_inspiration", max: 3 }], speed: { value: 30 }, ...(agileStrikes ? { agileStrikes: true } : {}) },
  }) as unknown as CharacterActionContext;
const ligne = (id: string, o: Partial<CombatParticipantRow>): CombatParticipantRow => ({ id, label: id, is_ally: true, conditions: [], turn_usage: {}, ac: 13, ...o }) as unknown as CombatParticipantRow;
const pj = ligne("Ysolde", { entity_id: "ent-ysolde" });
const orc = ligne("orc", { entity_id: "ent-orc", is_ally: false });
const appel = (agile: boolean) =>
  dansePnjFinissant({} as never, {
    campaignId: "c",
    combat: { round: 2, turn_index: 1 } as unknown as CombatRow,
    callerId: "u",
    ctx: fiche(agile),
    pj,
    finissant: orc,
    lignes: [pj, orc],
    debout: () => true,
    at: {},
    plan: null,
    present: [{ entityId: "ent-orc", zone: "engaged" }],
    demiVitesseDe: () => 4.5,
    etatsDe: () => [],
    locale: "fr",
  });

describe("dansePnjFinissant (V4-197)", () => {
  beforeEach(() => {
    frappes.length = 0;
  });

  it("sans Frappes agiles, la danse s'écarte sans frapper", async () => {
    const r = await appel(false);
    expect(r?.frappe).toBeUndefined();
    expect(frappes).toHaveLength(0);
    expect(r?.present).toEqual([{ entityId: "ent-orc", zone: "near" }]);
  });

  it("avec Frappes agiles, la frappe à mains nues vient d'abord, et ses dégâts sont rendus", async () => {
    const r = await appel(true);
    expect(frappes).toEqual([expect.objectContaining({ frappeAgile: true, cible: { label: "orc", ac: 13 } })]);
    expect(r?.frappe).toEqual({ degats: 7 });
    expect(r?.faits[0]).toContain("frappe l'orc");
  });
});
