import { describe, expect, it } from "vitest";
import { lecteurDeCompetences, type CatalogueDeCompetences } from "./competences";
import { niveauDePersonnage } from "./niveauDePersonnage";
import { heuresPour } from "./pratique";

const JEU: CatalogueDeCompetences = [
  { key: "t-corps", name: "Corps d'essai", family: "fond", core: "vigor" },
  { key: "t-hache", name: "Haches", family: "armes", weapons: ["handaxe"] },
  { key: "t-puits", name: "Puits", family: "magie", roles: ["channeling"] },
  { key: "t-pain", name: "Pain", family: "metiers" },
];
const de = (niveaux: Record<string, number>) => niveauDePersonnage([], { catalogue: JEU, lecteur: lecteurDeCompetences(JEU, Object.fromEntries(Object.entries(niveaux).map(([k, n]) => [k, heuresPour(n)]))) });

describe("V5-50 — le niveau auquel on se compare", () => {
  it("avec des classes, leur somme ; 1 au moins", () => {
    expect(niveauDePersonnage([{ level: 3 }, { level: 2 }])).toBe(5);
    expect(niveauDePersonnage([])).toBe(1);
  });
  it("sans classe, la meilleure façon de se battre et la Vigueur, de 1 à 20", () => {
    expect(de({ "t-hache": 7, "t-corps": 5 })).toBe(6);
    expect(de({ "t-puits": 9, "t-hache": 2, "t-corps": 3 })).toBe(6);
    expect(de({})).toBe(1);
    expect(de({ "t-hache": 34, "t-corps": 30 })).toBe(20);
  });
  it("un métier ne rend pas plus dangereux", () => {
    expect(de({ "t-pain": 12, "t-corps": 2 })).toBe(1);
  });
});
