import { describe, expect, it } from "vitest";
import { conversionDansLaPhrase, sansComposantesVS, sansComposanteVerbale, typesDeConversion } from "./sortsPsychiques";

const aptitude = { modifiers: [{ target: "spell_damage_to.psychic.warlock", value: 1 }, { target: "spell_no_vs.warlock.enchantment", value: 1 }, { target: "spell_no_vs.warlock.illusion", value: 1 }] };

describe("Sorts psychiques (V4-197)", () => {
  it("un sort de la liste qui inflige des dégâts peut passer en psychiques", () => {
    expect(typesDeConversion([aptitude], { classLists: ["warlock", "wizard"], inflige: true })).toEqual(["psychic"]);
  });
  it("ni un sort sans dégâts, ni un sort d'une autre liste", () => {
    expect(typesDeConversion([aptitude], { classLists: ["warlock"], inflige: false })).toEqual([]);
    expect(typesDeConversion([aptitude], { classLists: ["cleric"], inflige: true })).toEqual([]);
    expect(typesDeConversion([{ modifiers: [] }], { classLists: ["warlock"], inflige: true })).toEqual([]);
  });
  it("sans composante verbale ni somatique : l'école, en anglais ou en français, et la liste", () => {
    expect(sansComposantesVS([aptitude], { classLists: ["warlock"], school: "Enchantement" })).toBe(true);
    expect(sansComposantesVS([aptitude], { classLists: ["warlock"], school: "Illusion" })).toBe(true);
    expect(sansComposantesVS([aptitude], { classLists: ["warlock"], school: "Evocation" })).toBe(false);
    expect(sansComposantesVS([aptitude], { classLists: ["bard"], school: "Enchantment" })).toBe(false);
    expect(sansComposantesVS([aptitude], { classLists: ["warlock"], school: null })).toBe(false);
  });
  it("le solo nomme le type dans la phrase, seulement s'il est permis", () => {
    expect(conversionDansLaPhrase("Je lance une décharge en dégâts psychiques", ["psychic"])).toBe("psychic");
    expect(conversionDansLaPhrase("Décharge Psychique sur le garde", ["psychic"])).toBe("psychic");
    expect(conversionDansLaPhrase("Je lance une décharge", ["psychic"])).toBeNull();
    expect(conversionDansLaPhrase("décharge psychique", [])).toBeNull();
  });
});

describe("V4-197 — Illusions améliorées : sans composante verbale", () => {
  const fiche = [{ modifiers: [{ target: "spell_no_v.any.illusion", value: 1 }, { target: "spell_school_also.convocation-de-bete.illusion", value: 1 }] }];
  it("ôte la seule composante verbale d'un sort d'Illusion, de toute liste", () => {
    expect(sansComposanteVerbale(fiche, { school: "Illusion", classLists: ["bard"] })).toBe(true);
    expect(sansComposantesVS(fiche, { school: "Illusion", classLists: ["bard"] })).toBe(false);
    expect(sansComposanteVerbale(fiche, { school: "Évocation", classLists: ["wizard"] })).toBe(false);
  });
  it("vaut pour un sort qui peut prendre l'école Illusion", () => {
    expect(sansComposanteVerbale(fiche, { school: "Invocation", classLists: ["druid"], cle: "convocation-de-bete" })).toBe(true);
  });
});
