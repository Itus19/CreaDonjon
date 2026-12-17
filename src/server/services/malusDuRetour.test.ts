import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { effectToRow, effetDuRetour } from "@/src/core/rules/durableEffects";

/**
 * V4-175 — le malus du retour d'un PNJ : lu à ses jets, et baissé par le « Repos long » de toute la table quand
 * il ne compte pas déjà ses jours sur l'horloge de la scène. La base est simulée.
 */
vi.mock("server-only", () => ({}));
let rows: unknown[] = [];
let horloge: { day: number; hour: number; minute: number } | null = null;
let mj = true;
const maj: { id: string; label?: string; payload?: unknown }[] = [];
const supprimes: string[] = [];
vi.mock("@/src/server/repos/activeEffects", () => ({
  listFeatureEffectsForBearers: async () => rows,
  listReturnPenaltyEffects: async () => rows,
  updateFeatureEffect: async (_s: unknown, id: string, patch: { label?: string; payload?: unknown }) => {
    maj.push({ id, ...patch });
  },
  deleteFeatureEffect: async (_s: unknown, id: string) => {
    supprimes.push(id);
  },
}));
vi.mock("@/src/server/repos/campaigns", () => ({
  isCampaignGm: async () => mj,
  listCampaignCharacters: async () => [{ entity_id: "pj", is_pc: true }],
}));
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => (horloge ? { time: horloge } : null) }));

const { malusDuRetourDuPnj, reposLongDesPnj } = await import("./malusDuRetour");
const supabase = {} as SupabaseClient<Database>;

const effet = (id: string, porteur: { entity_id: string | null; combat_participant_id: string | null }, malus: number, revenuA?: { day: number; hour: number; minute: number }) => ({
  id,
  ...porteur,
  campaign_id: "camp",
  source_kind: "feature",
  created_at: "2026-12-17T00:00:00Z",
  ...effectToRow(effetDuRetour({ bearer: porteur.entity_id ?? `participant:${porteur.combat_participant_id}`, source: "pretre", ruleKey: "raise-dead", malus, round: null, ...(revenuA ? { revenuA } : {}) }), "raise-dead"),
});

beforeEach(() => {
  rows = [];
  horloge = null;
  mj = true;
  maj.length = 0;
  supprimes.length = 0;
});

describe("malusDuRetourDuPnj", () => {
  it("aucun effet : 0, sans lire la scène", async () => {
    expect(await malusDuRetourDuPnj(supabase, { campaignId: "camp", participantId: "p1" })).toBe(0);
  });
  it("le malus posé, moins les jours entiers de l'horloge", async () => {
    rows = [effet("fx", { entity_id: null, combat_participant_id: "p1" }, 4, { day: 1, hour: 6, minute: 0 })];
    horloge = { day: 3, hour: 7, minute: 0 };
    expect(await malusDuRetourDuPnj(supabase, { campaignId: "camp", participantId: "p1" })).toBe(-2);
  });
});

describe("reposLongDesPnj", () => {
  it("réservé au MJ", async () => {
    mj = false;
    expect(await reposLongDesPnj(supabase, { campaignId: "camp", userId: "u" })).toBe("forbidden");
  });
  it("sans horloge : chaque malus d'un PNJ baisse d'un point, celui d'un PJ n'est pas touché, un malus à 1 tombe", async () => {
    rows = [
      effet("pnj", { entity_id: "garde", combat_participant_id: null }, 4),
      effet("ligne", { entity_id: null, combat_participant_id: "p1" }, 1),
      effet("pj", { entity_id: "pj", combat_participant_id: null }, 4),
    ];
    expect(await reposLongDesPnj(supabase, { campaignId: "camp", userId: "u" })).toEqual({ baisses: 2 });
    expect(maj).toHaveLength(1);
    expect(maj[0]).toMatchObject({ id: "pnj", label: "Revenu·e d'entre les morts (–3)", payload: { malusDuRetour: 3 } });
    expect(supprimes).toEqual(["ligne"]);
  });
  it("avec horloge et heure du retour, les jours comptent déjà : rien ne baisse deux fois", async () => {
    horloge = { day: 2, hour: 0, minute: 0 };
    rows = [effet("pnj", { entity_id: "garde", combat_participant_id: null }, 4, { day: 1, hour: 0, minute: 0 })];
    expect(await reposLongDesPnj(supabase, { campaignId: "camp", userId: "u" })).toEqual({ baisses: 0 });
    expect(maj).toEqual([]);
  });
});
