import { describe, expect, it } from "vitest";
import { aptitudesAtteintes, armesDesAptitudes, secondeLameOuverte, secondeLameOuverteAuVolet, sousClassesDuPersonnage } from "./armesDAptitudeALaTable";

/** Une sous-classe inventée : sa lame au niveau 3, une autre aptitude au niveau 9. */
const blocs = {
  "lame-test": [{ blockType: "subclass_features", data: { features: [{ feature: "lame-test-lame", level: 3 }, { feature: "lame-test-plus", level: 9 }] } }],
  "lame-test-lame": [
    {
      blockType: "modifiers",
      data: {
        modifiers: [],
        weapons: [{ id: "lame", label: { fr: "Lame d'essai" }, damage_dice: "1d6", damage_type: "psychic", properties: ["finesse", "thrown"], extra: { label: { fr: "Seconde lame" }, damage_dice: "1d4" } }],
      },
    },
  ],
};

describe("V4-197 — les armes d'aptitude à l'écran du MJ", () => {
  it("la sous-classe au niveau de sa classe : ses aptitudes atteintes seulement", () => {
    const sc = sousClassesDuPersonnage([{ class: { kind: "rule", key: "rogue" }, level: 5, subclass: { kind: "rule", key: "lame-test" } }, { class: { kind: "rule", key: "fighter" }, level: 1 }]);
    expect(sc).toEqual([{ cle: "lame-test", niveau: 5 }]);
    expect(aptitudesAtteintes(sc, blocs)).toEqual(["lame-test-lame"]);
  });

  it("la lame et sa seconde lame, jouées par le chemin des armes", () => {
    const armes = armesDesAptitudes(["lame-test-lame", "inconnue"], blocs);
    expect(armes.map((a) => [a.id, a.label, a.weapon.damageDice, a.bonus?.de ?? null])).toEqual([
      ["aptitude:lame", "Lame d'essai", "1d6", null],
      ["aptitude:lame:bonus", "Seconde lame", "1d4", "aptitude:lame"],
    ]);
  });

  it("la seconde lame : ouverte pendant son tour après une attaque à la lame ; grisée sinon, ou une fois jouée", () => {
    const budget = { at: "2:1", action: 0, bonus: 1, attacks: 0, extraNotMagic: 0, lightAttack: true };
    expect(secondeLameOuverte({ budget, sonTour: true, tour: "2:1" })).toBe(true);
    expect(secondeLameOuverte({ budget: { ...budget, lightAttack: false }, sonTour: true, tour: "2:1" })).toBe(false);
    // Un budget d'un tour passé se lit neuf.
    expect(secondeLameOuverte({ budget, sonTour: true, tour: "3:1" })).toBe(false);
    expect(secondeLameOuverte({ budget, sonTour: false, tour: "2:1" })).toBe(false);
    expect(secondeLameOuverte({ budget: undefined, sonTour: true, tour: undefined })).toBe(false);
  });

  it("au volet de combat d'un PJ : son rang et le tour du combat datent le budget", () => {
    const budget = { at: "2:1", action: 0, bonus: 1, attacks: 0, extraNotMagic: 0, lightAttack: true };
    expect(secondeLameOuverteAuVolet({ budget, combat: { round: 2, turnIndex: 1 }, rang: 2 })).toBe(true);
    expect(secondeLameOuverteAuVolet({ budget, combat: { round: 2, turnIndex: 0 }, rang: 2 })).toBe(false);
    expect(secondeLameOuverteAuVolet({ budget: null, combat: { round: 2, turnIndex: 1 }, rang: 2 })).toBe(false);
    expect(secondeLameOuverteAuVolet(null)).toBe(false);
  });
});
