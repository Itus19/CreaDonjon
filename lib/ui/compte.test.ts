import { describe, expect, it } from "vitest";
import { compteDuContexte, proposerLApp, sectionsCompte } from "./compte";

const monde = (mode: "campaign" | "solo" | null, myRole: "gm" | "player" | null) => ({
  id: Math.random().toString(),
  mode,
  myRole,
  nextSession: null,
  myCharacter: null,
  players: [],
});

describe("ligne de contexte du Compte (V3.1-80)", () => {
  it("compte les mondes menés, joués et en solo, sans recouvrement", () => {
    expect(compteDuContexte([monde("campaign", "gm"), monde("campaign", "player"), monde("campaign", "player"), monde("campaign", "player"), monde("solo", "gm")])).toEqual({
      mene: 1,
      joue: 3,
      solo: 1,
    });
  });
  it("aucun monde : tout à zéro", () => {
    expect(compteDuContexte([])).toEqual({ mene: 0, joue: 0, solo: 0 });
  });
});

describe("sections du Compte (V3.1-80)", () => {
  it("huit sections dans l'ordre décidé quand on a rejoint par un lien", () => {
    // V3.1-224 : « Mon fournisseur d'IA » juste après la connexion — un réglage du compte, pas un goût d'affichage.
    expect(sectionsCompte({ aRejointParUnLien: true, avecApp: true })).toEqual(["identite", "connexion", "ia", "app", "invitation", "apparence", "langue", "suppression"]);
  });
  it("sans lien d'invitation, la section et son entrée de sommaire disparaissent", () => {
    expect(sectionsCompte({ aRejointParUnLien: false, avecApp: false })).toEqual(["identite", "connexion", "ia", "apparence", "langue", "suppression"]);
  });
  it("sur la machine : ses règles à copier, ni connexion ni suppression (V5-72, V5-73)", () => {
    expect(sectionsCompte({ aRejointParUnLien: false, avecApp: false, surLaMachine: true })).toEqual(["identite", "ia", "regles", "apparence", "langue"]);
  });
});

describe("proposer l'app à installer (V4-7)", () => {
  it("à qui mène une table ou joue en solo, jamais à qui joue seulement", () => {
    expect(proposerLApp({ mene: 1, joue: 0, solo: 0 }, false)).toBe(true);
    expect(proposerLApp({ mene: 0, joue: 2, solo: 1 }, false)).toBe(true);
    expect(proposerLApp({ mene: 0, joue: 3, solo: 0 }, false)).toBe(false);
  });
  it("pas sur l'app déjà installée", () => {
    expect(proposerLApp({ mene: 1, joue: 0, solo: 0 }, true)).toBe(false);
  });
});
