import { describe, expect, it } from "vitest";
import type { ResumeVille } from "../../schemas/blocks/historySummary";
import { etatDeVilleEn, etatDuMondeEn, maitreEn } from "./carteADate";
import { MONDE_ESSAI } from "./mondeEssai";
import { simulateHistory } from "./simulate";

// Fondée en 120 par « a », prise par « b » en 300, libre en 450, reprise par « a » en 600 ; ruinée en 700, refondée en 820.
const ville: ResumeVille = ["v", 120, [[120, "a"], [300, "b"], [450, null], [600, "a"]], 5000, 500, 700, 820, [], []];

describe("la carte à une date (V3.2-198)", () => {
  it("maitreEn : personne avant la fondation, le bon maître entre deux prises, le dernier après", () => {
    expect(maitreEn(ville, 100)).toBeNull();
    expect(maitreEn(ville, 120)).toBe("a");
    expect(maitreEn(ville, 299)).toBe("a");
    expect(maitreEn(ville, 300)).toBe("b");
    expect(maitreEn(ville, 500)).toBeNull();
    expect(maitreEn(ville, 2000)).toBe("a");
  });

  it("une ville est absente avant sa fondation, en ruine entre l'abandon et la refondation", () => {
    expect(etatDeVilleEn(ville, 119)).toBe("absente");
    expect(etatDeVilleEn(ville, 699)).toBe("vivante");
    expect(etatDeVilleEn(ville, 700)).toBe("ruine");
    expect(etatDeVilleEn(ville, 820)).toBe("vivante");
  });

  it("etatDuMondeEn(présent) égale la carte : chaque ville de la carte y est vivante, sous son État de la carte", () => {
    const chronique = simulateHistory(MONDE_ESSAI, { years: 300 });
    const monde = etatDuMondeEn(chronique.summary!, MONDE_ESSAI.presentYear);
    for (const site of MONDE_ESSAI.sites) {
      const v = monde.villes.find((x) => x.siteId === site.id);
      expect(v, site.id).toMatchObject({ etat: "vivante", maitre: site.stateId });
    }
    for (const s of MONDE_ESSAI.states) expect(monde.etats.map((e) => e.stateId)).toContain(s.id);
  });

  it("au début de l'histoire, moins de villes qu'au présent", () => {
    const chronique = simulateHistory(MONDE_ESSAI, { years: 300 });
    const debut = etatDuMondeEn(chronique.summary!, chronique.startYear);
    const present = etatDuMondeEn(chronique.summary!, MONDE_ESSAI.presentYear);
    expect(debut.villes.filter((v) => v.etat === "vivante").length).toBeLessThanOrEqual(present.villes.filter((v) => v.etat === "vivante").length);
  });
});
