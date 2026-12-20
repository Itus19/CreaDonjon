import { describe, expect, it } from "vitest";
import { aPartsEgales, pas, peutAjouter, peutRetirer, resteARepartir } from "./reserveDeDegats";

describe("V4-118 (H4) : les pas d'une réserve de dégâts à la table", () => {
  const r = { total: 14, plafond: 10, parts: { a: 10, b: 2, c: 2 } };

  it("le reste à répartir, et le plafond qui grise le « + »", () => {
    expect(resteARepartir(r)).toBe(0);
    expect(peutAjouter({ ...r, parts: { a: 10, b: 2, c: 1 } }, "a")).toBe(false);
    expect(peutAjouter({ ...r, parts: { a: 10, b: 2, c: 1 } }, "c")).toBe(true);
    expect(peutAjouter(r, "b")).toBe(false); // plus rien à répartir
    expect(peutRetirer({ ...r, parts: { a: 0 } }, "a")).toBe(false);
  });

  it("un pas permis change une part, un pas interdit ne change rien", () => {
    expect(pas(r, "a", -1)).toEqual({ a: 9, b: 2, c: 2 });
    expect(pas(r, "b", 1)).toEqual(r.parts);
  });

  it("« À parts égales » respecte le plafond", () => {
    expect(aPartsEgales(r, ["a", "b", "c"])).toEqual({ a: 5, b: 5, c: 4 });
    expect(aPartsEgales({ total: 14, plafond: 3, parts: {} }, ["a", "b"])).toEqual({ a: 3, b: 3 });
  });
});
