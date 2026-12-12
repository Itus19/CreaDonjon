import { describe, expect, it } from "vitest";
import { offreDeSortPaye, tailleDuLieu } from "./sortsPayants";

describe("sorts payants (V4-97)", () => {
  it("la taille du lieu se lit à sa population ; une capitale est toujours une ville", () => {
    expect(tailleDuLieu({ population: 120, zone: "bourg" })).toBe("village");
    expect(tailleDuLieu({ population: 2400, zone: "bourg" })).toBe("bourgade");
    expect(tailleDuLieu({ population: 12_000, zone: "ville" })).toBe("ville");
    expect(tailleDuLieu({ population: 800, zone: "capitale" })).toBe("ville");
  });

  it("un sort de niveau 3 n'est pas offert dans un village", () => {
    expect(offreDeSortPaye({ niveau: 3, taille: "village" })).toEqual({ ok: false, lieuMin: "bourgade" });
  });

  it("dans une ville, un sort de niveau 3 coûte le prix de la table plus ses composantes", () => {
    expect(offreDeSortPaye({ niveau: 3, taille: "ville" })).toEqual({ ok: true, prixCp: 30_000, tableCp: 30_000, composantesCp: 0 });
    // Revigorer (niveau 3) : un diamant de 300 po, consumé.
    expect(offreDeSortPaye({ niveau: 3, taille: "ville", composanteCoutPo: 300 })).toEqual({ ok: true, prixCp: 60_000, tableCp: 30_000, composantesCp: 30_000 });
  });

  it("suit la table du SRD : mineur 30 po partout, 4 et 5 à 2 000 po en bourgade, 9 en ville seulement", () => {
    expect(offreDeSortPaye({ niveau: 0, taille: "village" })).toMatchObject({ ok: true, prixCp: 3000 });
    expect(offreDeSortPaye({ niveau: 5, taille: "bourgade" })).toMatchObject({ ok: true, prixCp: 200_000 });
    expect(offreDeSortPaye({ niveau: 9, taille: "bourgade" })).toEqual({ ok: false, lieuMin: "ville" });
  });
});

describe("qui vend ses sorts", () => {
  it("une prêtresse toujours ; un autre lanceur seulement si sa magie a été vue", async () => {
    const { vendSesSorts } = await import("./sortsPayants");
    expect(vendSesSorts({ archetype: "pretre", facettes: new Set() })).toBe(true);
    expect(vendSesSorts({ archetype: "voyageur", facettes: new Set() })).toBe(false);
    expect(vendSesSorts({ archetype: null, facettes: new Set(["magic"]) })).toBe(true);
    expect(vendSesSorts({ archetype: null, facettes: new Set(["spell_seen:cure-wounds"]) })).toBe(true);
  });
});

describe("usages par jour d'un lanceur, hors combat", () => {
  it("se comptent dans la journée et repartent le lendemain ; à volonté, sans compter", async () => {
    const { usagesRestants, compterUnLancer } = await import("./sortsPayants");
    expect(usagesRestants({ usages: null, cle: "spell:light", etat: undefined, jour: 3 })).toBeNull();
    expect(usagesRestants({ usages: 2, cle: "spell:cure-wounds", etat: undefined, jour: 3 })).toBe(2);
    const un = compterUnLancer({ cle: "spell:cure-wounds", etat: undefined, jour: 3 });
    const deux = compterUnLancer({ cle: "spell:cure-wounds", etat: un, jour: 3 });
    expect(usagesRestants({ usages: 2, cle: "spell:cure-wounds", etat: deux, jour: 3 })).toBe(0);
    expect(usagesRestants({ usages: 2, cle: "spell:cure-wounds", etat: deux, jour: 4 })).toBe(2);
    expect(compterUnLancer({ cle: "spell:cure-wounds", etat: deux, jour: 4 })).toEqual({ jour: 4, utilises: { "spell:cure-wounds": 1 } });
  });
});
