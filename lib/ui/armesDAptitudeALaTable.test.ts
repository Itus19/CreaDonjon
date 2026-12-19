import { describe, expect, it } from "vitest";
import { aptitudesAtteintes, armesDesAptitudes, sousClassesDuPersonnage } from "./armesDAptitudeALaTable";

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
});
