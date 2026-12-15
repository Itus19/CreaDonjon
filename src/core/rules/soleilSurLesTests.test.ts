import { describe, expect, it } from "vitest";
import type { Rng } from "../dice/rng";
import { chercherLeCache } from "./cache";
import { litLeSoleil, modificateursDesTraits, testAuSoleil } from "./situation";

// V4-190 — « While in sunlight, Disadvantage on ability checks and attack rolls » (Sensibilité au soleil, SRD 5.2.1) :
// sur tous les tests d'une créature, pas seulement ses attaques.

const KOBOLD = modificateursDesTraits([{ name: "Sunlight Sensitivity" }, { name: "Pack Tactics" }]);
const LOUP = modificateursDesTraits([{ name: "Pack Tactics" }]);
const suite = (...valeurs: number[]): Rng => {
  let i = 0;
  return { nextInt: () => (valeurs[i++] ?? 1) - 1 };
};

describe("V4-190 — la Sensibilité au soleil sur les tests", () => {
  it("lit le soleil seulement quand une règle le demande, sur ce type de jet", () => {
    expect(litLeSoleil(KOBOLD, ["check"])).toBe(true);
    expect(litLeSoleil(KOBOLD, ["attack"])).toBe(true);
    expect(litLeSoleil(LOUP, ["check"])).toBe(false);
    expect(litLeSoleil(KOBOLD, ["save"])).toBe(false);
  });
  it("en plein soleil, désavantage au test, avec la raison ; à l'ombre, rien", () => {
    expect(testAuSoleil(KOBOLD, true)).toEqual({ avantage: "disadvantage", raisons: ["Sunlight Sensitivity"] });
    expect(testAuSoleil(KOBOLD, false)).toEqual({ avantage: "normal", raisons: [] });
    expect(testAuSoleil(LOUP, true)).toEqual({ avantage: "normal", raisons: [] });
  });
  it("chercher le caché : le désavantage ôte 5 à la Perception passive et fait garder le pire dé", () => {
    // Passive 10 + 5 = 15 trouve un total de 15 ; avec désavantage, 10 ne le trouve plus.
    expect(chercherLeCache({ bonusPerception: 5, stealthTotal: 15 }, suite(1))).toEqual({ trouve: true, parPassive: true });
    const r = chercherLeCache({ bonusPerception: 5, stealthTotal: 15, avantage: "disadvantage" }, suite(18, 4));
    expect(r).toMatchObject({ trouve: false, parPassive: false, jet: { naturel: 4, total: 9 } });
    // L'avantage ajoute 5 à la passive, et garde le meilleur dé.
    expect(chercherLeCache({ bonusPerception: 0, stealthTotal: 15, avantage: "advantage" }, suite(1))).toEqual({ trouve: true, parPassive: true });
    expect(chercherLeCache({ bonusPerception: 0, stealthTotal: 18, avantage: "advantage" }, suite(3, 19))).toMatchObject({ trouve: true, jet: { naturel: 19, total: 19 } });
  });
});
