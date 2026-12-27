import { describe, expect, it } from "vitest";
import { sansTraces } from "./passageSansTrace";
import { charmeeParLaSource, estUnTestSocial, lignesCharmeesPar } from "./influence";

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

describe("Charmé à la table : les pastilles « Charmé par toi » (V4-195, esquisse A)", () => {
  it("liste les lignes que la source a charmées, sans les autres", () => {
    const effets = [
      { bearer: "participant:a", conditions: ["charmed"], source: "pj" },
      { bearer: "participant:b", conditions: ["charmed"], source: "autre" },
      { bearer: "participant:c", conditions: ["frightened"], source: "pj" },
    ];
    const lignes = [
      { id: "a", label: "Brann", porteur: "participant:a" },
      { id: "b", label: "Ilse", porteur: "participant:b" },
      { id: "c", label: "Gob", porteur: "participant:c" },
    ];
    expect(lignesCharmeesPar(effets, lignes, "pj")).toEqual([{ id: "a", label: "Brann" }]);
  });
  it("un test social, c'est Tromperie, Intimidation, Représentation ou Persuasion", () => {
    expect(estUnTestSocial("persuasion")).toBe(true);
    expect(estUnTestSocial("insight")).toBe(false);
  });
});
