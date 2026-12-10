import { describe, expect, it } from "vitest";
import { characterSheet, type ActiveEffect, type CharacterBuild, type ResolvedRuleset } from "./sheet";

/** V4-134 — la Sorcellerie innée hausse le DD des sorts de 1 (cible `spell_dc`). */
const SORCERER = {
  key: "sorcerer",
  label: "Ensorceleur",
  hitDie: 6,
  savingThrowProficiencies: ["con", "cha"] as const,
  spellcasting: { ability: "cha" as const, slotsByLevel: { 1: { 1: 2 } } },
};
const build: CharacterBuild = {
  species: "human",
  classes: [{ key: "sorcerer", level: 1 }],
  abilities: { assigned: { str: 8, dex: 14, con: 14, int: 10, wis: 10, cha: 16 } },
  featureKeys: [],
};
const ruleset: ResolvedRuleset = { classes: { sorcerer: SORCERER }, features: {} };

describe("spell_dc", () => {
  it("sans effet : 8 + maîtrise + Charisme ; sous la Sorcellerie innée : un de plus", () => {
    expect(characterSheet(build, ruleset, [], []).spellcasting?.saveDc).toBe(13);
    const innee: ActiveEffect = { key: "innate-sorcery", label: "Sorcellerie innée", modifiers: [{ target: "spell_dc", op: "add", value: 1, layer: 7, source: "effect:innate-sorcery", label: "Sorcellerie innée" }] };
    expect(characterSheet(build, ruleset, [], [innee]).spellcasting?.saveDc).toBe(14);
  });
});
