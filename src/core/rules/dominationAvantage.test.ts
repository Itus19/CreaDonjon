import { describe, expect, it } from "vitest";
import { zEffect } from "./triggers";
import { issueSiCombattue, spellSummary } from "./spellCast";
import type { EffectsBlockData } from "@/src/core/schemas/rule-blocks/spellBlocks";

/**
 * V4-180 — Domination (et les charmes du même texte) : « elle fait son jet avec
 * l'Avantage si vous ou vos alliés la combattez ». Le nœud `saving_throw` porte
 * `advantage_if_fighting` ; le lanceur, en combat, donne l'Avantage à la cible.
 */
const domination = {
  targets: { kind: "creature", filter: { creature_types: ["humanoid"] } },
  effects: [{ action: "saving_throw", who: "target", ability: "wis", dc: { op: "ref", name: "spell_save_dc" }, advantage_if_fighting: true, on_fail: [{ action: "apply_effect", who: "target", effect: "dominate-person" }] }],
  durable_effects: [],
  variants: null,
} as unknown as EffectsBlockData;

describe("advantage_if_fighting", () => {
  it("le nœud se valide", () => {
    expect(zEffect.safeParse(domination.effects[0]).success).toBe(true);
  });
  it("le résumé du sort le dit", () => {
    expect(spellSummary(domination).save).toEqual({ ability: "wis", half: false, advantageIfFighting: true });
  });
  it("un sort sans la mention n'en dit rien", () => {
    const sans = { ...domination, effects: [{ ...domination.effects[0], advantage_if_fighting: undefined }] } as unknown as EffectsBlockData;
    expect(spellSummary(sans).save).toEqual({ ability: "wis", half: false });
  });
});

describe("issueSiCombattue", () => {
  it("l'Avantage s'ajoute ; un Désavantage l'annule ; un échec d'office reste", () => {
    expect(issueSiCombattue(null)).toBe("advantage");
    expect(issueSiCombattue("advantage")).toBe("advantage");
    expect(issueSiCombattue("disadvantage")).toBeNull();
    expect(issueSiCombattue("fail")).toBe("fail");
  });
});
