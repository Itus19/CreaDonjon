import { describe, expect, it } from "vitest";
import { sansTraces } from "./passageSansTrace";
import { charmeeParLaSource } from "./influence";

describe("Passage sans trace (V4-195)", () => {
  it("le porteur du sort ne laisse aucune trace", () => {
    expect(sansTraces([{ ruleKey: "pass-without-trace" }])).toBe(true);
    expect(sansTraces([{ ruleKey: "bless" }, {}])).toBe(false);
  });
});

describe("Charmé : l'Avantage social de la source (V4-195)", () => {
  it("seule la source du charme a l'Avantage", () => {
    const effets = [{ conditions: ["charmed"], source: "pj" }];
    expect(charmeeParLaSource(effets, "pj")).toBe(true);
    expect(charmeeParLaSource(effets, "autre")).toBe(false);
    expect(charmeeParLaSource([{ conditions: ["frightened"], source: "pj" }], "pj")).toBe(false);
  });
});
