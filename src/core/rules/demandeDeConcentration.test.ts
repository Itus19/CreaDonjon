import { describe, expect, it } from "vitest";
import { demandeDeConcentration } from "./saveRequest";

describe("V4-168 — la demande de concentration d'un PJ touché à la table", () => {
  it("24 dégâts : Constitution DD 12, rien d'autre à l'échec ni à la réussite", () => {
    const d = demandeDeConcentration({ cible: "Lia", tenu: "Bénédiction", degats: 24, avantage: false });
    expect(d).toEqual({
      label: "Concentration de Lia (Bénédiction)",
      ability: "con",
      dc: 12,
      effect: { on_fail: { damage: 0, conditions: [] }, on_success: { damage: 0, conditions: [] }, concentration: { label: "Bénédiction" } },
    });
  });
  it("peu de dégâts : DD 10 ; l'avantage de la fiche (Esprit occulte) se fige dans la demande", () => {
    const d = demandeDeConcentration({ cible: "Lia", tenu: "Bénédiction", degats: 3, avantage: true });
    expect(d.dc).toBe(10);
    expect(d.effect.roll_mode).toBe("advantage");
  });
  it("beaucoup de dégâts : DD plafonné à 30", () => {
    expect(demandeDeConcentration({ cible: "Lia", tenu: "X", degats: 100, avantage: false }).dc).toBe(30);
  });
});
