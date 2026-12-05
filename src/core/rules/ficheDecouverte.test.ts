import { describe, expect, it } from "vitest";
import { bourseEnMots, caEstimee, texteCa } from "./ficheDecouverte";

const cotte = { category: "Heavy" as const, base: 16, dexBonus: false };
const bouclier = { category: "Shield" as const, base: 2, dexBonus: false };
const cuir = { category: "Light" as const, base: 11, dexBonus: true };
const chemise = { category: "Medium" as const, base: 13, dexBonus: true };

describe("caEstimee", () => {
  it("garde en cotte de mailles et bouclier : CA 18, sans jet", () => {
    const ca = caEstimee({ armures: [cotte, bouclier] });
    expect(ca).toEqual({ min: 18, max: 18 });
    expect(texteCa(ca)).toBe("18");
  });
  it("armure légère sans la Dextérité : « 11 + ? »", () => {
    expect(texteCa(caEstimee({ armures: [cuir] }))).toBe("11 + ?");
  });
  it("armure légère avec la Dextérité connue : exacte", () => {
    expect(caEstimee({ armures: [cuir], dexMod: 3 })).toEqual({ min: 14, max: 14 });
  });
  it("armure intermédiaire : la Dextérité plafonne à +2", () => {
    expect(texteCa(caEstimee({ armures: [chemise] }))).toBe("13 à 15");
    expect(caEstimee({ armures: [chemise], dexMod: 4 })).toEqual({ min: 15, max: 15 });
  });
  it("sans armure vue : 10 + Dextérité", () => {
    expect(texteCa(caEstimee({ armures: [] }))).toBe("10 + ?");
    expect(caEstimee({ armures: [bouclier], dexMod: 1 })).toEqual({ min: 13, max: 13 });
  });
  it("la CA découverte l'emporte", () => {
    expect(caEstimee({ armures: [cuir], acConnue: 15 })).toEqual({ min: 15, max: 15 });
  });
  it("la plus solide de plusieurs armures vues", () => {
    expect(caEstimee({ armures: [cuir, cotte] })).toEqual({ min: 16, max: 16 });
  });
});

describe("bourseEnMots", () => {
  it("décrite, jamais chiffrée", () => {
    expect(bourseEnMots(0)).toBe("vide");
    expect(bourseEnMots(30)).toBe("maigre");
    expect(bourseEnMots(300)).toBe("bien garnie");
    expect(bourseEnMots(3000)).toBe("rebondie");
  });
});
