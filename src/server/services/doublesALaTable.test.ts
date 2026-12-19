import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ActiveDurableEffect } from "@/src/core/rules/durableEffects";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
type TypedClient = SupabaseClient<Database>;

vi.mock("server-only", () => ({}));
const directs: { quoi: string; id: string; payload?: unknown }[] = [];
const signes: unknown[] = [];
vi.mock("@/src/server/repos/activeEffects", () => ({
  updateFeatureEffect: async (_s: unknown, id: string, patch: { payload?: unknown }) => void directs.push({ quoi: "maj", id, payload: patch.payload }),
  deleteFeatureEffect: async (_s: unknown, id: string) => void directs.push({ quoi: "retrait", id }),
}));
vi.mock("@/src/server/services/engineSigning", () => ({ applySignedEngineChange: async (_s: unknown, p: { changes: unknown[] }) => void signes.push(...p.changes) }));

const { coupSurLesDoublesALaTable } = await import("./doublesALaTable");

/**
 * V4-195 (Image miroir à la table) : une touche sur le porteur de doubles, un d6 par double ; un 3 ou plus détourne
 * le coup, et le compte restant s'écrit (MJ directement, joueuse par écriture signée).
 */
const effet = (doubles: number): ActiveDurableEffect => ({
  instanceId: "11111111-1111-4111-8111-111111111111",
  effectId: "mirror-image",
  activationId: "mirror-image",
  label: "Image miroir",
  bearer: "pj-1",
  source: "pj-1",
  conditions: [],
  modifiers: [],
  concentration: false,
  endsOn: [],
  remainingRounds: 10,
  untilTurnEnd: null,
  untilRest: false,
  tokenGrants: null,
  tokenUsesLeft: 0,
  startedRound: 1,
  doubles,
  ruleKey: "mirror-image",
});
const supabase = {} as unknown as TypedClient;
const de = (face: number) => ({ nextInt: () => face - 1 });
const base = {
  campaignId: "c",
  porteur: "pj-1",
  ligne: { bearer: "entity" as const, id: "pj-1" },
  porteurLabel: "Lyra",
  assaillant: { conditions: [], senses: {} },
};

describe("Image miroir à la table", () => {
  beforeEach(() => {
    directs.length = 0;
    signes.length = 0;
  });

  it("le MJ : un 3 détourne le coup, le compte passe à 2", async () => {
    const r = await coupSurLesDoublesALaTable(supabase, { ...base, effets: [effet(3)], callerIsGm: true, rng: de(3) });
    expect(r?.detourne).toBe(true);
    expect(r?.phrase).toContain("2 restantes");
    expect(directs).toEqual([{ quoi: "maj", id: effet(3).instanceId, payload: expect.objectContaining({ doubles: 2 }) }]);
  });

  it("le dernier double parti, l'effet tombe", async () => {
    await coupSurLesDoublesALaTable(supabase, { ...base, effets: [effet(1)], callerIsGm: true, rng: de(6) });
    expect(directs).toEqual([{ quoi: "retrait", id: effet(1).instanceId }]);
  });

  it("des 1 et 2 : le porteur est touché, rien ne s'écrit", async () => {
    const r = await coupSurLesDoublesALaTable(supabase, { ...base, effets: [effet(2)], callerIsGm: true, rng: de(2) });
    expect(r?.detourne).toBe(false);
    expect(directs).toEqual([]);
  });

  it("une joueuse : l'effet est retiré puis reposé avec son compte, par écriture signée", async () => {
    await coupSurLesDoublesALaTable(supabase, { ...base, ligne: { bearer: "participant", id: "22222222-2222-4222-8222-222222222222" }, porteur: "pj-1", effets: [effet(3)], callerIsGm: false, rng: de(4) });
    expect(signes).toEqual([
      { kind: "effect_remove", id: effet(3).instanceId },
      expect.objectContaining({ kind: "effect_add", bearer: "participant", id: "22222222-2222-4222-8222-222222222222", effect: expect.objectContaining({ payload: expect.objectContaining({ doubles: 2 }) }) }),
    ]);
  });

  it("un assaillant doté de vision véritable n'est pas trompé", async () => {
    const r = await coupSurLesDoublesALaTable(supabase, { ...base, assaillant: { conditions: [], senses: { truesight: 36 } }, effets: [effet(3)], callerIsGm: true, rng: de(6) });
    expect(r).toBeNull();
  });
});
