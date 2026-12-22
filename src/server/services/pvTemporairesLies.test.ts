import { describe, expect, it, vi, beforeEach } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";

/**
 * V4-197 (Vitalité de l'arbre) — le lien des PV temporaires sur la Rage du donneur, et leur chute à sa fin : direct
 * pour le MJ et le personnage de l'appelant, signé pour le reste ; un total plus haut que le don reste.
 */

vi.mock("server-only", () => ({}));
const ecrits: { effet: unknown[]; ligne: unknown[]; etat: unknown[]; signes: unknown[] } = { effet: [], ligne: [], etat: [], signes: [] };
let effetsDuDonneur: unknown[] = [];
vi.mock("@/src/server/repos/activeEffects", () => ({
  listFeatureEffectsForEntity: async () => effetsDuDonneur,
  updateFeatureEffect: async (_s: unknown, id: string, patch: unknown) => void ecrits.effet.push({ id, patch }),
}));
vi.mock("@/src/server/repos/combats", () => ({ updateCombatParticipant: async (_s: unknown, id: string, patch: unknown) => void ecrits.ligne.push({ id, patch }) }));
vi.mock("@/src/server/services/runtimeState", () => ({
  getEntityRuntimeState: async (_s: unknown, entityId: string) => ({ hp: { current: 20, temp: entityId === "brune" ? 7 : 15 } }),
  applyRuntimeStateChange: async (_s: unknown, p: unknown) => void ecrits.etat.push(p),
}));
vi.mock("@/src/server/services/engineSigning", () => ({ applySignedEngineChange: async (_s: unknown, p: { changes: unknown[] }) => void ecrits.signes.push(...p.changes) }));

const { lierLesPvTemporaires, faireTomberLesPvLies } = await import("./pvTemporairesLies");
const supabase = {} as SupabaseClient<Database>;
const ligne = (id: string, entity_id: string | null, temp_hp: number, label: string) => ({ id, entity_id, temp_hp, label }) as never;
const participants = [ligne("l-brune", "brune", 7, "Brune"), ligne("l-loup", null, 4, "Loup"), ligne("l-ari", "ari", 15, "Ari")];
const pcIds = new Set(["brune", "ari"]);

beforeEach(() => {
  ecrits.effet = [];
  ecrits.ligne = [];
  ecrits.etat = [];
  ecrits.signes = [];
});

describe("PV temporaires liés à la Rage", () => {
  it("se lient à la Rage du donneur, sous la clé d'entité d'un PJ", async () => {
    effetsDuDonneur = [{ id: "rage-1", payload: { effectId: "rage", pvTemporairesLies: [{ porteur: "participant:l-loup", montant: 2 }] } }];
    await lierLesPvTemporaires(supabase, { campaignId: "c", entityId: "brune", effetId: "rage", dons: [{ who: "brune", amount: 7 }, { who: "participant:l-loup", amount: 4 }, { who: "participant:l-ari", amount: 0 }], participants, pcIds });
    expect(ecrits.effet).toEqual([{ id: "rage-1", patch: { payload: { effectId: "rage", pvTemporairesLies: [{ porteur: "participant:l-loup", montant: 4 }, { porteur: "brune", montant: 7 }] } } }]);
  });

  it("sans la Rage, rien n'est lié", async () => {
    effetsDuDonneur = [];
    await lierLesPvTemporaires(supabase, { campaignId: "c", entityId: "brune", effetId: "rage", dons: [{ who: "brune", amount: 7 }], participants, pcIds });
    expect(ecrits.effet).toEqual([]);
  });

  it("tombent à la fin : le personnage de la joueuse directement, le loup signé ; un total plus haut reste", async () => {
    const fin = { label: "Rage", payload: { effectId: "rage", pvTemporairesLies: [{ porteur: "brune", montant: 7 }, { porteur: "participant:l-loup", montant: 4 }, { porteur: "ari", montant: 6 }] } } as never;
    const phrases = await faireTomberLesPvLies(supabase, { campaignId: "c", finis: [fin], participants, pcIds, gm: false, ownEntityId: "brune", callerId: "u" });
    expect(ecrits.etat).toMatchObject([{ entityId: "brune", patch: { hp: { temp: 0 } } }]);
    expect(ecrits.ligne).toEqual([{ id: "l-brune", patch: { tempHp: 0 } }]);
    expect(ecrits.signes).toEqual([{ kind: "participant", id: "l-loup", temp_hp: 0 }]);
    expect(phrases).toEqual(["Brune perd ses PV temporaires (Rage prend fin).", "Loup perd ses PV temporaires (Rage prend fin)."]);
  });
});
