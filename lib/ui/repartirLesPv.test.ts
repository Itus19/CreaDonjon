import { describe, expect, it } from "vitest";
import { ajusterLaPart, resteARepartir } from "./repartirLesPv";

describe("V4-197 — répartir un total tiré", () => {
  it("dit ce qui reste et borne chaque pas", () => {
    const parts = { a: 5, b: 5, c: 4 };
    expect(resteARepartir(14, parts)).toBe(0);
    expect(ajusterLaPart(parts, "a", 1, 14)).toEqual(parts);
    const moins = ajusterLaPart(parts, "a", -3, 14);
    expect(moins).toEqual({ a: 2, b: 5, c: 4 });
    expect(ajusterLaPart(moins, "b", 5, 14)).toEqual({ a: 2, b: 8, c: 4 });
    expect(ajusterLaPart({ a: 0 }, "a", -1, 3)).toEqual({ a: 0 });
  });
});
