import { describe, expect, it } from "vitest";
import { arcaneRecoverySlots, decideShortRest, hitDiceForShortRest, reposCourtDemande, SHORT_REST_MIN_MINUTES } from "./shortRest";

describe("reposCourtDemande — le joueur dit que son personnage se repose un moment", () => {
  it.each(["je me repose une heure", "On fait une pause d'une heure", "repos court", "je prends un court repos", "nous nous reposons un peu", "je souffle un moment au bord du chemin"])("« %s »", (t) => {
    expect(reposCourtDemande(t)).toBe(true);
  });
  it.each(["je cours sans me reposer", "« repose-toi », dit-elle", "je repose l'épée sur la table", "je dors", "je marque une pause avant de répondre"])("pas « %s »", (t) => {
    expect(reposCourtDemande(t)).toBe(false);
  });
});

describe("decideShortRest — le moteur valide le repos court (règles 2024 : une heure au moins)", () => {
  it("sans durée écrite, une heure", () => {
    expect(decideShortRest({ demande: true, minutesEcrites: null, enCombat: false })).toEqual({ minutes: SHORT_REST_MIN_MINUTES, repos: "applique" });
  });
  it("une demi-heure ne suffit pas, mais le temps passe", () => {
    expect(decideShortRest({ demande: true, minutesEcrites: 30, enCombat: false })).toEqual({ minutes: 30, repos: "trop_court" });
  });
  it("jamais en combat, ni sans demande", () => {
    expect(decideShortRest({ demande: true, minutesEcrites: null, enCombat: true })).toBeNull();
    expect(decideShortRest({ demande: false, minutesEcrites: null, enCombat: false })).toBeNull();
  });
});

describe("hitDiceForShortRest — les dés de vie dépensés pour soigner sans gâcher", () => {
  it("rien à soigner : aucun dé", () => {
    expect(hitDiceForShortRest({ missing: 0, available: { d6: 1 }, conMod: 2, texte: "je me repose" })).toEqual({});
  });
  it("autant de dés que la blessure en absorbe en moyenne, au moins un", () => {
    // d6 + 2 : 5,5 en moyenne ; 12 PV manquants → 2 dés.
    expect(hitDiceForShortRest({ missing: 12, available: { d6: 3 }, conMod: 2, texte: "je me repose" })).toEqual({ d6: 2 });
    expect(hitDiceForShortRest({ missing: 2, available: { d6: 3 }, conMod: 2, texte: "je me repose" })).toEqual({ d6: 1 });
  });
  it("jamais plus que ceux qui restent", () => {
    expect(hitDiceForShortRest({ missing: 40, available: { d6: 1 }, conMod: 2, texte: "repos court" })).toEqual({ d6: 1 });
  });
  it("le joueur peut dire combien, ou aucun", () => {
    expect(hitDiceForShortRest({ missing: 40, available: { d6: 3 }, conMod: 2, texte: "repos court en dépensant 1 dé de vie" })).toEqual({ d6: 1 });
    expect(hitDiceForShortRest({ missing: 40, available: { d6: 3 }, conMod: 2, texte: "repos court sans dé de vie" })).toEqual({});
  });
});

describe("arcaneRecoverySlots — Restauration magique : les emplacements rendus", () => {
  it("niveau 1 : un emplacement du 1er niveau", () => {
    expect(arcaneRecoverySlots({ used: { "1": 2 }, wizardLevel: 1 })).toEqual({ "1": 1 });
  });
  it("niveau 4 : deux niveaux, le plus haut d'abord", () => {
    expect(arcaneRecoverySlots({ used: { "1": 2, "2": 1 }, wizardLevel: 4 })).toEqual({ "2": 1 });
    expect(arcaneRecoverySlots({ used: { "1": 2 }, wizardLevel: 4 })).toEqual({ "1": 2 });
  });
  it("jamais un emplacement du 6e niveau ou plus", () => {
    expect(arcaneRecoverySlots({ used: { "6": 1, "5": 1 }, wizardLevel: 20 })).toEqual({ "5": 1 });
  });
  it("rien de dépensé : rien à rendre", () => {
    expect(arcaneRecoverySlots({ used: {}, wizardLevel: 3 })).toEqual({});
  });
});
