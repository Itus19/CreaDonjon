import { describe, expect, it } from "vitest";
import { abjurationDemandee, ciblesDAbjuration, perceptionDivineDemandee, PERCEPTION_DIVINE } from "./paladin";

describe("V4-191 — le Conduit divin du paladin au tour solo", () => {
  it("la phrase demande la Perception divine", () => {
    expect(perceptionDivineDemandee("J'use de ma Perception divine")).toBe(true);
    expect(perceptionDivineDemandee("je sonde la pièce de mon sens divin")).toBe(true);
    expect(perceptionDivineDemandee("je perçois la salle")).toBe(false);
  });

  it("la phrase demande l'Abjuration d'ennemis", () => {
    expect(abjurationDemandee("J'abjure le diable")).toBe(true);
    expect(abjurationDemandee("abjuration d'ennemis sur le zombie")).toBe(true);
    expect(abjurationDemandee("j'attaque le diable")).toBe(false);
  });

  it("les cibles : les nommés d'abord, au plus le modificateur de Charisme (une au moins)", () => {
    expect(ciblesDAbjuration([2, 0, 2], 4, 3)).toEqual([2, 0]);
    expect(ciblesDAbjuration([1, 2, 3], 4, 2)).toEqual([1, 2]);
    expect(ciblesDAbjuration([], 4, 2)).toEqual([0, 1]);
    expect(ciblesDAbjuration([], 3, -1)).toEqual([0]);
    expect(ciblesDAbjuration([], 0, 3)).toEqual([]);
  });

  it("la Perception divine révèle Célestes, Fiélons et Morts-vivants à 18 m", () => {
    expect(PERCEPTION_DIVINE).toEqual({ what: "creatures", creature_types: ["celestial", "fiend", "undead"], range_m: 18 });
  });
});
