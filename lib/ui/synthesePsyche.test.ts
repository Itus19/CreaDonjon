import { describe, expect, it } from "vitest";
import { penchantIntime, polesMarques } from "./synthesePsyche";

const TABLE = {
  a: { label: "A", positive: { label: "Haut", gender: "m" }, negative: { label: "Bas", gender: "m" } },
  b: { label: "B", positive: { label: "Clair", gender: "m" }, negative: { label: "Sombre", gender: "m" } },
} as const;

describe("synthèse de la psyché", () => {
  it("ne cite que les pôles marqués, du plus fort au plus faible", () => {
    const out = polesMarques(["a", "b"] as const, TABLE, { a: 20, b: -50 });
    expect(out).toHaveLength(2);
    expect(out[0]).toMatch(/^Sombre/);
    expect(out[1]).toMatch(/^Haut/);
    expect(polesMarques(["a", "b"] as const, TABLE, { a: 11, b: -5 })).toEqual([]);
  });

  it("dit le côté d'un penchant intime et s'il est net", () => {
    expect(penchantIntime(0)).toBeNull();
    expect(penchantIntime(-20)).toEqual({ cote: "gauche", net: false });
    expect(penchantIntime(60)).toEqual({ cote: "droite", net: true });
  });
});
