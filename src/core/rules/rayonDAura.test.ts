import { describe, expect, it } from "vitest";
import { porteUneAura, rayonDeLAuraDuPaladin } from "./auras";

const fiche = (...classes: { key: string; level: number }[]) => ({ classes: classes.map((c) => ({ class: { kind: "rule", key: c.key }, level: c.level })) });

describe("rayonDeLAuraDuPaladin (V4-166, l'aura sur le plan)", () => {
  it("3 m dès le niveau 6 de paladin, 9 m au niveau 18, rien avant", () => {
    expect(rayonDeLAuraDuPaladin(fiche({ key: "paladin", level: 5 }))).toBeNull();
    expect(rayonDeLAuraDuPaladin(fiche({ key: "paladin", level: 6 }))).toBe(3);
    expect(rayonDeLAuraDuPaladin(fiche({ key: "paladin", level: 17 }))).toBe(3);
    expect(rayonDeLAuraDuPaladin(fiche({ key: "paladin", level: 18 }))).toBe(9);
  });

  it("lit le niveau de paladin, pas le niveau total d'une fiche multiclassée", () => {
    expect(rayonDeLAuraDuPaladin(fiche({ key: "fighter", level: 10 }, { key: "paladin", level: 4 }))).toBeNull();
    expect(rayonDeLAuraDuPaladin(fiche({ key: "fighter", level: 2 }, { key: "paladin", level: 6 }))).toBe(3);
  });

  it("une donnée illisible ne porte pas d'aura, et porteUneAura suit le même seuil", () => {
    expect(rayonDeLAuraDuPaladin(null)).toBeNull();
    expect(rayonDeLAuraDuPaladin({ classes: "paladin" })).toBeNull();
    expect(porteUneAura(fiche({ key: "paladin", level: 6 }))).toBe(true);
    expect(porteUneAura(fiche({ key: "paladin", level: 5 }))).toBe(false);
  });
});
