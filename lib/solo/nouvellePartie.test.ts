import { describe, expect, it } from "vitest";
import { calendrierDeLaPartie, zNouvellePartie, zTempsDeLaPartie } from "./nouvellePartie";

const RULESET = "11111111-1111-4111-8111-111111111111";

describe("V3.2-184 — le temps d'une nouvelle partie", () => {
  it("un monde vierge doit dire son calendrier et sa date de départ", () => {
    const base = { name: "Ma partie", worldSeed: 12, reglages: {}, source: "vierge", rulesetId: RULESET };
    expect(zNouvellePartie.safeParse(base).success).toBe(false);
    expect(zNouvellePartie.safeParse({ ...base, temps: { calendrier: "gregorian", depart: { mode: "season", season: "summer" }, annee: 1 } }).success).toBe(true);
  });

  it("refuse un calendrier, une saison ou un mode inconnus", () => {
    expect(zTempsDeLaPartie.safeParse({ calendrier: "julien", depart: { mode: "random" }, annee: 1 }).success).toBe(false);
    expect(zTempsDeLaPartie.safeParse({ calendrier: "gregorian", depart: { mode: "season", season: "mousson" }, annee: 1 }).success).toBe(false);
    expect(zTempsDeLaPartie.safeParse({ calendrier: "gregorian", depart: { mode: "demain" }, annee: 1 }).success).toBe(false);
  });

  it("même graine, même date ; le calendrier choisi et l'année donnée", () => {
    const temps = { calendrier: "gregorian" as const, depart: { mode: "random" as const }, annee: 355 };
    const a = calendrierDeLaPartie(temps, 99);
    expect(calendrierDeLaPartie(temps, 99)).toEqual(a);
    expect(a.currentDate).toMatchObject({ year: 355, precision: "day" });
    expect(a.months[0]?.name).toBe("Janvier");
  });
});
