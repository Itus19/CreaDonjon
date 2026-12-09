import { describe, expect, it } from "vitest";
import { entreesDuMenu, resultatActionCommune } from "./actionsCommunes";

describe("V4-66 — actions communes à la table (écran)", () => {
  it("dit ce que le serveur a joué", () => {
    expect(resultatActionCommune({ enBonus: false, over: false, interdit: null })).toEqual({ cle: "actionJouee" });
    expect(resultatActionCommune({ enBonus: true, over: false, interdit: null })).toEqual({ cle: "actionJoueeBonus" });
    expect(resultatActionCommune({ enBonus: false, over: true, interdit: null })).toEqual({ cle: "actionHorsBudget" });
    expect(resultatActionCommune({ enBonus: false, over: true, interdit: "Neutralisé" })).toEqual({ cle: "actionInterdite", etat: "Neutralisé" });
  });

  it("le menu d'une ligne : trois actions, puis Aider chaque allié du même camp", () => {
    const lignes = [
      { id: "b", label: "Bandit", is_ally: false },
      { id: "c", label: "Chef", is_ally: false },
      { id: "g", label: "Garin", is_ally: true },
    ];
    expect(entreesDuMenu(lignes[0]!, lignes).map((e) => e.value)).toEqual(["dodge", "disengage", "dash", "help:c"]);
  });
});
