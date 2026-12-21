import { describe, expect, it } from "vitest";
import { botteEnPlusDeLaPhrase, botteEnPlusJouee } from "./botteEnPlus";

const lourde = { properties: ["heavy", "two-handed"], isRanged: false };
describe("Botte en plus (Rossée de racines)", () => {
  it("se joue à son tour, avec une arme lourde ou polyvalente au corps à corps", () => {
    expect(botteEnPlusJouee({ permises: ["push", "topple"], choix: "topple", arme: lourde, sonTour: true, botteJouee: "cleave" })).toBe("topple");
    expect(botteEnPlusJouee({ permises: ["push", "topple"], choix: "push", arme: { properties: ["versatile"], isRanged: false }, sonTour: true, botteJouee: null })).toBe("push");
  });
  it("pas hors de son tour, ni à distance, ni avec une arme légère, ni deux fois la même", () => {
    expect(botteEnPlusJouee({ permises: ["push", "topple"], choix: "topple", arme: lourde, sonTour: false, botteJouee: null })).toBeNull();
    expect(botteEnPlusJouee({ permises: ["push", "topple"], choix: "topple", arme: { properties: ["heavy"], isRanged: true }, sonTour: true, botteJouee: null })).toBeNull();
    expect(botteEnPlusJouee({ permises: ["push", "topple"], choix: "topple", arme: { properties: ["light"], isRanged: false }, sonTour: true, botteJouee: null })).toBeNull();
    expect(botteEnPlusJouee({ permises: ["push", "topple"], choix: "topple", arme: lourde, sonTour: true, botteJouee: "topple" })).toBeNull();
    expect(botteEnPlusJouee({ permises: [], choix: "topple", arme: lourde, sonTour: true, botteJouee: null })).toBeNull();
  });
  it("la phrase choisit", () => {
    expect(botteEnPlusDeLaPhrase("Je frappe l'orc pour le renverser", ["push", "topple"])).toBe("topple");
    expect(botteEnPlusDeLaPhrase("je le repousse d'un coup de hache", ["push", "topple"])).toBe("push");
    expect(botteEnPlusDeLaPhrase("je frappe l'orc", ["push", "topple"])).toBeNull();
    expect(botteEnPlusDeLaPhrase("je le renverse", [])).toBeNull();
  });
});
