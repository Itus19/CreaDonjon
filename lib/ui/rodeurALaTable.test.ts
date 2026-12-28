import { describe, expect, it } from "vitest";
import { aLeSavoirDuChasseur } from "./rodeurALaTable";

describe("aLeSavoirDuChasseur (V4-173, esquisse 4A)", () => {
  const rodeur = (level: number, sousClasse: string | null) => [{ class: { kind: "rule", key: "ranger" }, level, subclass: sousClasse ? { kind: "rule", key: sousClasse } : null }];
  it("un Chasseur, dès le niveau 3", () => {
    expect(aLeSavoirDuChasseur(rodeur(2, "hunter"))).toBe(false);
    expect(aLeSavoirDuChasseur(rodeur(3, "hunter"))).toBe(true);
    expect(aLeSavoirDuChasseur(rodeur(20, null))).toBe(false);
  });
});
