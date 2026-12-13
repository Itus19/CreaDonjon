import { describe, expect, it, vi } from "vitest";
import { abonnerFeuilles, feuilleOuverte, signalerFeuille } from "./feuillesOuvertes";

describe("feuillesOuvertes (V4-162)", () => {
  it("prévient les abonnés seulement quand l'état change", () => {
    const rappel = vi.fn();
    const fin = abonnerFeuilles(rappel);
    signalerFeuille("offre", true);
    signalerFeuille("offre", true);
    expect(feuilleOuverte("offre")).toBe(true);
    expect(rappel).toHaveBeenCalledTimes(1);
    signalerFeuille("offre", false);
    expect(feuilleOuverte("offre")).toBe(false);
    expect(rappel).toHaveBeenCalledTimes(2);
    fin();
    signalerFeuille("offre", true);
    expect(rappel).toHaveBeenCalledTimes(2);
    signalerFeuille("offre", false);
  });
});
