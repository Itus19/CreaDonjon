import { describe, expect, it } from "vitest";
import { affiniteDe, CATALOGUE_DES_PACTES, direLePacte, FINS_DE_PACTE, GENRES_DE_PACTE, MENACE, menaceDe, PHRASE_DE_LA_FIN, signeraient } from "./pactes";

const plusFort = { forceIci: 100, forceLa: 200, relation: -0.6, rancune: 1, gout: 0 };

describe("la menace (V4-279, specs/societes.md §3.3)", () => {
  it("un voisin plus fort et brouillé menace ; plus faible, ou en bons termes, non", () => {
    expect(menaceDe(plusFort)).toBeGreaterThan(MENACE);
    expect(menaceDe({ ...plusFort, forceLa: 90 })).toBe(0);
    expect(menaceDe({ ...plusFort, relation: 0.4, rancune: 0 })).toBe(0);
  });
  it("monte avec la force, la brouille, la rancune et le goût de la force", () => {
    const base = menaceDe(plusFort);
    for (const pire of [{ forceLa: 260 }, { relation: -0.9 }, { rancune: 2 }, { gout: 0.5 }]) expect(menaceDe({ ...plusFort, ...pire })).toBeGreaterThan(base);
  });
});

describe("qui signe avec qui", () => {
  const proches = affiniteDe({ relation: 0.3, memeFoi: true, memePouvoir: true, ecart: 0.1 });
  const eloignes = affiniteDe({ relation: -0.3, memeFoi: false, memePouvoir: false, ecart: 0.4 });
  it("on s'allie plus volontiers entre proches", () => expect(proches).toBeGreaterThan(eloignes));
  it("mais l'intérêt l'emporte : une grande menace rapproche des gens que tout sépare, une petite non", () => {
    expect(signeraient(MENACE, eloignes)).toBe(false);
    expect(signeraient(2, eloignes)).toBe(true);
    expect(signeraient(MENACE, proches)).toBe(true);
    // Sans menace, aucune affinité ne fait un pacte de défense.
    expect(signeraient(MENACE - 0.01, 1)).toBe(false);
  });
});

describe("le catalogue", () => {
  it("dit de chaque pacte ce qu'il change, d'où vient ce choix, et se nomme en français", () => {
    for (const g of GENRES_DE_PACTE) {
      const p = CATALOGUE_DES_PACTES[g];
      expect(p.source.length, g).toBeGreaterThan(0);
      expect(p.change.length, g).toBeGreaterThan(0);
      expect(p.nom).not.toMatch(/_/);
    }
    for (const f of FINS_DE_PACTE) expect(PHRASE_DE_LA_FIN[f]).not.toMatch(/_/);
  });
  it("se dit avec ses membres et contre qui", () => {
    expect(direLePacte("defence", ["Mirval", "Combes"], "Ostrelande")).toBe("Pacte de défense entre Mirval et Combes, contre Ostrelande");
    expect(direLePacte("tutelage", ["Mirval", "Ostrelande"], null)).toBe("Mirval sous la tutelle d'Ostrelande");
  });
});
