import { describe, expect, it } from "vitest";
import { emplacementRenduSous, emplacementsOfferts, niveauDEmplacementDansLaPhrase } from "./emplacementsOfferts";

describe("V4-197 — un emplacement au choix (`any_slot`)", () => {
  it("offre les niveaux qui restent, à partir du plus bas permis, la réserve de pacte comprise", () => {
    expect(emplacementsOfferts({ base: 1, totaux: { 1: 4, 2: 2, 3: 1 }, depenses: { "1": 4, "3": 1 }, pacte: null, pacteDepense: 0 })).toEqual([{ niveau: 2, restants: 2 }]);
    expect(emplacementsOfferts({ base: 1, totaux: {}, depenses: {}, pacte: { count: 2, slotLevel: 3 }, pacteDepense: 1 })).toEqual([{ niveau: 3, restants: 1 }]);
  });

  it("lit dans la phrase le niveau dit, sinon rien", () => {
    expect(niveauDEmplacementDansLaPhrase("je renforce ma garde avec un emplacement de niveau 3")).toBe(3);
    expect(niveauDEmplacementDansLaPhrase("avec un emplacement du 2e niveau")).toBe(2);
    expect(niveauDEmplacementDansLaPhrase("je renforce ma garde")).toBeNull();
  });
});

describe("V4-197 — un emplacement rendu sous celui du sort (Divination experte)", () => {
  it("le plus haut dépensé, sous le niveau du sort et au plus le plafond", () => {
    expect(emplacementRenduSous("spell_slot.below:5", 4, { "1": 1, "2": 2, "3": 1 })).toBe(3);
    expect(emplacementRenduSous("spell_slot.below:5", 9, { "5": 1, "6": 1 })).toBe(5);
    expect(emplacementRenduSous("spell_slot.below:5", 2, { "2": 1 })).toBeNull();
    expect(emplacementRenduSous("spell_slot.3", 4, { "3": 1 })).toBeNull();
  });
});
