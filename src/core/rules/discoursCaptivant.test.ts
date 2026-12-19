import { describe, expect, it } from "vitest";
import { resolveEffectList, zEffect } from "./triggers";
import { issueSiCombattue, spellSummary } from "./spellCast";
import type { EffectsBlockData } from "@/src/core/schemas/rule-blocks/spellBlocks";

/**
 * V4-195 — Discours captivant : « toute créature que vous ou vos compagnons
 * êtes en train d'affronter réussit automatiquement ce JS ». Le nœud
 * `saving_throw` porte `success_if_fighting` ; l'appelant, qui sait qui on
 * combat, donne l'issue « success » à la cible, et l'exécuteur ne lance aucun dé.
 */
const discours = {
  targets: { kind: "creature" },
  effects: [{ action: "saving_throw", who: "target", ability: "wis", dc: { op: "num", value: 14 }, success_if_fighting: true, on_fail: [{ action: "apply_condition", who: "target", key: "charmed" }] }],
  durable_effects: [],
  variants: null,
} as unknown as EffectsBlockData;

describe("success_if_fighting", () => {
  it("le nœud se valide et le résumé du sort le dit", () => {
    expect(zEffect.safeParse(discours.effects[0]).success).toBe(true);
    expect(spellSummary(discours).save).toEqual({ ability: "wis", half: false, successIfFighting: true });
  });

  it("l'issue « success » : réussie d'office, sans dé, la branche d'échec ne part pas", () => {
    const ctx = { actors: { target: { conditions: [], features: [], numbers: { "save.wis": -5 }, saveOutcomes: { wis: "success" as const } } } };
    const rng = { nextInt: () => 0 };
    const out = resolveEffectList(discours.effects, ctx, { event: "spell_cast", subject: "barde" }, rng);
    const jet = out[0]!;
    expect(jet).toMatchObject({ action: "saving_throw", passed: true, automatic: true, roll: 0 });
    expect(out.some((e) => e.action === "apply_condition")).toBe(false);
  });

  it("issueSiCombattue en réussite : elle l'emporte sur tout", () => {
    expect(issueSiCombattue(null, "success")).toBe("success");
    expect(issueSiCombattue("fail", "success")).toBe("success");
    expect(issueSiCombattue("disadvantage", "success")).toBe("success");
    // L'Avantage (Domination) reste le défaut.
    expect(issueSiCombattue(null)).toBe("advantage");
  });
});
