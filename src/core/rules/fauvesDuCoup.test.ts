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

describe("la réplique illusoire sur le plan (V4-197)", () => {
  const gob = { cle: "gob", pos: { x: 1.5, y: 0 } };
  const clerc = (p: Partial<PorteurDeFauve> = {}): PorteurDeFauve => ({ cle: "clerc", camp: true, pos: { x: 0, y: 0 }, neutralise: false, objet: { x: 3, y: 0 }, ...p });
  const lui = { cle: "clerc", camp: true, pos: { x: 0, y: 0 } };
  const allie = { cle: "ari", camp: true, pos: { x: 1.5, y: 1.5 } };

  it("Distraction : le clerc et sa réplique au contact de la cible ; pas un allié, pas une cible Aveuglée", () => {
    expect(fauvesDuCoup({ attaquant: lui, cible: gob, porteurs: [clerc({ distractionM: 1.5 })] })).toEqual({ avantage: "advantage", raisons: ["une réplique illusoire qui la distrait"] });
    expect(fauvesDuCoup({ attaquant: allie, cible: gob, porteurs: [clerc({ distractionM: 1.5 })] }).avantage).toBe("normal");
    expect(fauvesDuCoup({ attaquant: lui, cible: { ...gob, aveugle: true }, porteurs: [clerc({ distractionM: 1.5 })] }).avantage).toBe("normal");
    expect(fauvesDuCoup({ attaquant: lui, cible: gob, porteurs: [clerc({ distractionM: 1.5, objet: { x: 6, y: 0 } })] }).avantage).toBe("normal");
    expect(fauvesDuCoup({ attaquant: lui, cible: gob, porteurs: [clerc({ distractionM: 1.5, objet: null })] }).avantage).toBe("normal");
  });

  it("Distraction partagée : le clerc et ses alliés contre une créature au contact de la réplique, même loin du clerc", () => {
    const loin = clerc({ partageeM: 1.5, pos: { x: 20, y: 0 } });
    expect(fauvesDuCoup({ attaquant: allie, cible: gob, porteurs: [loin] }).avantage).toBe("advantage");
    expect(fauvesDuCoup({ attaquant: { ...lui, pos: { x: 20, y: 0 } }, cible: gob, porteurs: [loin] }).avantage).toBe("advantage");
    expect(fauvesDuCoup({ attaquant: { cle: "orc", camp: false, pos: { x: 3, y: 1.5 } }, cible: { cle: "ari", pos: { x: 3, y: 1.5 } }, porteurs: [loin] }).avantage).toBe("normal");
  });
});
