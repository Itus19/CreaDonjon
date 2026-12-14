import { describe, expect, it } from "vitest";
import { hauteurDuMeuble } from "./hauteurDesMeubles";

describe("V4-182 — la hauteur des meubles", () => {
  it("lit le repère avec ou sans le même article ; inconnu : null", () => {
    expect(hauteurDuMeuble("une table")).toBe(0.8);
    expect(hauteurDuMeuble("la table")).toBe(0.8);
    expect(hauteurDuMeuble("le comptoir")).toBe(1.1);
    expect(hauteurDuMeuble("un pilier")).toBeNull();
  });
});
