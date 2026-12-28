import { describe, expect, it } from "vitest";
import { conversionDansLaPhrase, sansComposantesVS, typesDeConversion } from "./sortsPsychiques";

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
