import { describe, expect, it } from "vitest";
import { decideLongRest, dureeDuReposLong, phraseRepos, sommeilDemande, LONG_REST_MIN_MINUTES, TRANCE_REST_MINUTES } from "./sleepRest";

describe("sommeilDemande — le joueur dit que son personnage dort", () => {
  it("reconnaît les tournures courantes", () => {
    for (const texte of ["je dors", "Je vais dormir", "je me couche", "je vais me coucher dans ma chambre", "je m'endors", "je fais un repos long", "on prend un long repos", "je dors jusqu'au matin", "je vais au lit"]) {
      expect(sommeilDemande(texte), texte).toBe(true);
    }
  });

  it("une négation, une parole ou un autre sens ne comptent pas", () => {
    for (const texte of ["je ne dors pas", "je reste éveillé sans dormir", "je lui demande « tu dors ? »", "je regarde la chambre", "je m'installe sur le lit", "je fais un repos court"]) {
      expect(sommeilDemande(texte), texte).toBe(false);
    }
  });
});

describe("decideLongRest — le moteur valide le repos long (règles 2024)", () => {
  const soir = { day: 1, hour: 22, minute: 0 };

  it("sans durée écrite, dormir vaut huit heures et un repos long", () => {
    expect(decideLongRest({ sommeil: true, minutesEcrites: null, enCombat: false, maintenant: soir, dernierRepos: null })).toEqual({ minutes: LONG_REST_MIN_MINUTES, repos: "applique" });
  });

  it("une durée écrite d'au moins 8 h compte ; plus courte, le temps passe sans repos long", () => {
    expect(decideLongRest({ sommeil: true, minutesEcrites: 9 * 60, enCombat: false, maintenant: soir, dernierRepos: null })).toEqual({ minutes: 9 * 60, repos: "applique" });
    expect(decideLongRest({ sommeil: true, minutesEcrites: 5 * 60, enCombat: false, maintenant: soir, dernierRepos: null })).toEqual({ minutes: 5 * 60, repos: "trop_court" });
  });

  it("un seul repos long par tranche de 16 h après la fin du précédent", () => {
    const fin = { day: 1, hour: 10, minute: 0 };
    expect(decideLongRest({ sommeil: true, minutesEcrites: null, enCombat: false, maintenant: soir, dernierRepos: fin })?.repos).toBe("trop_tot");
    expect(decideLongRest({ sommeil: true, minutesEcrites: null, enCombat: false, maintenant: { day: 2, hour: 2, minute: 0 }, dernierRepos: fin })?.repos).toBe("applique");
  });

  it("jamais en combat, jamais sans sommeil demandé", () => {
    expect(decideLongRest({ sommeil: true, minutesEcrites: null, enCombat: true, maintenant: soir, dernierRepos: null })).toBeNull();
    expect(decideLongRest({ sommeil: false, minutesEcrites: 8 * 60, enCombat: false, maintenant: soir, dernierRepos: null })).toBeNull();
  });
});

describe("V4-110 — la Transe (rest.trance) : un repos long en quatre heures", () => {
  const soir = { day: 3, hour: 22, minute: 0 };
  it("un elfe termine son repos long en quatre heures ; sans Transe, quatre heures sont trop courtes", () => {
    const requisElfe = dureeDuReposLong({ "rest.trance": 1 });
    expect(requisElfe).toBe(TRANCE_REST_MINUTES);
    expect(decideLongRest({ sommeil: true, minutesEcrites: null, enCombat: false, maintenant: soir, dernierRepos: null, requis: requisElfe })).toEqual({ minutes: 240, repos: "applique" });
    expect(decideLongRest({ sommeil: true, minutesEcrites: 240, enCombat: false, maintenant: soir, dernierRepos: null, requis: dureeDuReposLong({}) })).toEqual({ minutes: 240, repos: "trop_court" });
  });
  it("« j'entre en transe » est un repos demandé ; la phrase dit la durée de la règle", () => {
    expect(sommeilDemande("J'entre en transe près du feu.")).toBe(true);
    expect(phraseRepos("trop_court", TRANCE_REST_MINUTES)).toMatch(/4 heures de transe/);
    // V5-50 : sans classes, ni dés de vie ni emplacements.
    expect(phraseRepos("applique", undefined, true)).not.toMatch(/dés de vie|emplacement/);
    expect(phraseRepos("trop_court")).toMatch(/8 heures/);
  });
});
