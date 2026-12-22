import { describe, expect, it } from "vitest";
import { CIBLE_LOUP, fauvesDuCoup, metresDeLEffet, type PorteurDeFauve } from "./fauvesDuCoup";

const brune = (p: Partial<PorteurDeFauve> = {}): PorteurDeFauve => ({ cle: "brune", camp: true, pos: { x: 0, y: 0 }, neutralise: false, ...p });
const ari = { cle: "ari", camp: true, pos: { x: 4.5, y: 0 } };
const gob = { cle: "gob", camp: false, pos: { x: 1.5, y: 0 } };

describe("Loup et Lion autour du barbare (V4-197)", () => {
  it("lit les mètres de l'effet", () => {
    expect(metresDeLEffet([{ target: CIBLE_LOUP, value: 1.5 }, { target: "x", value: 3 }], CIBLE_LOUP)).toBe(1.5);
    expect(metresDeLEffet([], CIBLE_LOUP)).toBeUndefined();
  });

  it("Loup : un allié a l'Avantage contre l'ennemi au contact du barbare, pas le barbare lui-même", () => {
    expect(fauvesDuCoup({ attaquant: ari, cible: gob, porteurs: [brune({ loupM: 1.5 })] }).avantage).toBe("advantage");
    expect(fauvesDuCoup({ attaquant: { ...brune(), cle: "brune" }, cible: gob, porteurs: [brune({ loupM: 1.5 })] }).avantage).toBe("normal");
    expect(fauvesDuCoup({ attaquant: ari, cible: { ...gob, pos: { x: 3, y: 0 } }, porteurs: [brune({ loupM: 1.5 })] }).avantage).toBe("normal");
    expect(fauvesDuCoup({ attaquant: ari, cible: gob, porteurs: [brune({ loupM: 1.5, neutralise: true })] }).avantage).toBe("normal");
    // un ennemi n'en profite pas
    expect(fauvesDuCoup({ attaquant: { cle: "orc", camp: false, pos: { x: 0, y: 1.5 } }, cible: { cle: "ari", pos: { x: 0, y: 1.5 } }, porteurs: [brune({ loupM: 1.5 })] }).avantage).toBe("normal");
  });

  it("Lion : l'ennemi au contact a le Désavantage contre un autre que le barbare (ou un autre lion)", () => {
    const lion = brune({ lionM: 1.5 });
    expect(fauvesDuCoup({ attaquant: gob, cible: ari, porteurs: [lion] })).toEqual({ avantage: "disadvantage", raisons: ["un lion qui gronde au contact"] });
    expect(fauvesDuCoup({ attaquant: gob, cible: { cle: "brune", pos: { x: 0, y: 0 } }, porteurs: [lion] }).avantage).toBe("normal");
    expect(fauvesDuCoup({ attaquant: gob, cible: ari, porteurs: [lion, { cle: "ari", camp: true, pos: ari.pos, neutralise: false, lionM: 1.5 }] }).avantage).toBe("normal");
    expect(fauvesDuCoup({ attaquant: { ...gob, pos: { x: 6, y: 0 } }, cible: ari, porteurs: [lion] }).avantage).toBe("normal");
  });
});
