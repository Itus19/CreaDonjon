import { describe, expect, it } from "vitest";
import { generateScalingTable, resolveScalingTarget, scalingTableRows } from "./scaling";

describe("generateScalingTable", () => {
  it("renvoie la table telle quelle quand elle est deja presente (cas de l'import SRD)", () => {
    const data = {
      axis: "slot_level" as const,
      base: 3,
      rule: null,
      table: { "3": "8d6", "4": "9d6" },
    };
    expect(generateScalingTable(data, 9)).toEqual({ "3": "8d6", "4": "9d6" });
  });

  it("engendre la table a partir d'une regle reguliere, en fusionnant les des de meme face", () => {
    const data = {
      axis: "slot_level" as const,
      base: 3,
      rule: {
        kind: "delta_per_step" as const,
        target: "effects.e1.formula",
        per_step: { op: "dice" as const, count: 1, faces: 6 },
      },
      table: null,
    };
    const baseFormula = { op: "dice" as const, count: 8, faces: 6 };
    expect(generateScalingTable(data, 5, baseFormula)).toEqual({
      "3": "8d6",
      "4": "9d6",
      "5": "10d6",
    });
  });

  it("cumule des nombres simples de la meme facon", () => {
    const data = {
      axis: "character_level" as const,
      base: 1,
      rule: {
        kind: "delta_per_step" as const,
        target: "effects.e1.formula",
        per_step: { op: "num" as const, value: 1 },
      },
      table: null,
    };
    const baseFormula = { op: "num" as const, value: 2 };
    expect(generateScalingTable(data, 4, baseFormula)).toEqual({
      "1": "2",
      "2": "3",
      "3": "4",
      "4": "5",
    });
  });

  it("retombe sur une addition explicite quand les termes ne se fusionnent pas (faces differentes)", () => {
    const data = {
      axis: "slot_level" as const,
      base: 3,
      rule: {
        kind: "delta_per_step" as const,
        target: "effects.e1.formula",
        per_step: { op: "dice" as const, count: 1, faces: 4 },
      },
      table: null,
    };
    const baseFormula = { op: "dice" as const, count: 8, faces: 6 };
    expect(generateScalingTable(data, 4, baseFormula)).toEqual({
      "3": "8d6",
      "4": "8d6 + 1d4",
    });
  });

  it("ne genere rien sans formule de base pour une regle (rien a afficher plutot qu'une erreur)", () => {
    const data = {
      axis: "slot_level" as const,
      base: 3,
      rule: {
        kind: "delta_per_step" as const,
        target: "effects.e1.formula",
        per_step: { op: "dice" as const, count: 1, faces: 6 },
      },
      table: null,
    };
    expect(generateScalingTable(data, 5)).toEqual({});
  });
});

describe("resolveScalingTarget", () => {
  it("V4-55 : `effects.*` designe la formule principale de la charge d'effets", () => {
    const effectsData = { targets: { kind: "creature" as const }, effects: [{ action: "deal_damage" as const, who: "target", amount: { op: "dice" as const, count: 8, faces: 6 } }], durable_effects: [], variants: null };
    expect(resolveScalingTarget("effects.e1.formula", effectsData)).toEqual({
      op: "dice",
      count: 8,
      faces: 6,
    });
  });

  it("renvoie undefined si l'effet n'existe pas ou n'a pas de formule", () => {
    const effectsData = { targets: { kind: "creature" as const }, effects: [{ action: "narrate_hint" as const, text: "x" }], durable_effects: [], variants: null };
    expect(resolveScalingTarget("effects.e1.formula", effectsData)).toBeUndefined();
  });

  it("renvoie undefined pour une cible hors du bloc effects", () => {
    expect(resolveScalingTarget("spell_casting.level", undefined)).toBeUndefined();
  });
});

describe("scalingTableRows (V4-55, tableau soigné)", () => {
  it("donne l'ajout en dés et la moyenne de chaque palier, dans l'ordre", () => {
    const rows = scalingTableRows({ "4": "9d6", "3": "8d6", "5": "10d6" });
    expect(rows).toEqual([
      { level: 3, value: "8d6", added: null, average: 28 },
      { level: 4, value: "9d6", added: "+1d6", average: 31.5 },
      { level: 5, value: "10d6", added: "+1d6", average: 35 },
    ]);
  });

  it("retombe sur l'écart de moyenne quand les dés diffèrent", () => {
    const rows = scalingTableRows({ "1": "1d8+3", "2": "2d8+3" });
    expect(rows[1]?.added).toBe("+1d8");
    const mixte = scalingTableRows({ "1": "1d6", "2": "1d10" });
    expect(mixte[1]?.added).toBe("+2");
  });

  it("laisse sans moyenne une valeur qui n'est pas une formule", () => {
    const rows = scalingTableRows({ "1": "3 cibles", "2": "4 cibles" });
    expect(rows.map((r) => r.average)).toEqual([null, null]);
    expect(rows[1]?.added).toBeNull();
  });
});
