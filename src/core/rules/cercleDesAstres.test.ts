import { describe, expect, it } from "vitest";
import { characterSheet, type ActiveEffect, type CharacterBuild, type ResolvedRuleset } from "./sheet";
import { spellCastMatches } from "./afterSpell";
import { concentrationCheck } from "./spellCast";
import { zDurableEffect } from "../schemas/rule-blocks/effectVocabulary";
import { zFreeCast } from "../schemas/rule-blocks/choices";

// V4-197 — les briques du Cercle des Astres, génériques. Données inventées.

const rs: ResolvedRuleset = {
  classes: { druid: { key: "druid", label: "Druide", hitDie: 8, savingThrowProficiencies: ["int", "wis"] } },
  features: {
    carte: {
      key: "carte",
      label: "Carte",
      source: "subclass:astres",
      modifiers: [],
      spells: [{ key: "trait-lumineux", atLevel: 3, alwaysPrepared: true, freeCast: { uses: { ability: "wis" }, refresh: "long_rest" } }],
    },
  },
};
const build = (wis: number): CharacterBuild => ({ species: "human", classes: [{ key: "druid", level: 3 }], abilities: { assigned: { str: 10, dex: 10, con: 10, int: 10, wis, cha: 10 } }, featureKeys: ["carte"] });

describe("le lancer gratuit compté par une caractéristique (`uses: { ability }`)", () => {
  it("autant que le modificateur, au moins une fois", () => {
    expect(zFreeCast.parse({ uses: { ability: "wis" }, refresh: "long_rest" }).uses).toEqual({ ability: "wis" });
    expect(characterSheet(build(18), rs, [], []).grantedSpells[0]?.freeCast?.uses).toBe(4);
    expect(characterSheet(build(8), rs, [], []).grantedSpells[0]?.freeCast?.uses).toBe(1);
  });
});

describe("le plancher du d20 (`d20_floor.<clé>`)", () => {
  const dragon: ActiveEffect = {
    key: "e1",
    label: "Dragon",
    modifiers: [
      { target: "d20_floor.check.int", op: "set", value: 10, source: "effect:e1", label: "Dragon", layer: 7 },
      { target: "d20_floor.check.wis", op: "set", value: 10, source: "effect:e1", label: "Dragon", layer: 7 },
      { target: "d20_floor.concentration", op: "set", value: 10, source: "effect:e1", label: "Dragon", layer: 7 },
    ],
  };
  it("la fiche le porte tant que l'effet dure, et rien sans lui", () => {
    expect(characterSheet(build(14), rs, [], [dragon]).planchersDuD20).toEqual({ "check.int": 10, "check.wis": 10, concentration: 10 });
    expect(characterSheet(build(14), rs, [], []).planchersDuD20).toBeUndefined();
  });
  it("la concentration : un 3 tombé compte 10", () => {
    const rng = { nextInt: () => 2 };
    expect(concentrationCheck({ damage: 8, mod: 0, rollState: "normal", plancher: 10 }, rng)).toEqual({ dc: 10, natural: 10, total: 10, kept: true });
    expect(concentrationCheck({ damage: 8, mod: 0, rollState: "normal" }, rng).natural).toBe(3);
  });
});

describe("un effet qui en chasse d'autres (`replaces`)", () => {
  it("se lit sur l'effet qui dure", () => {
    const e = zDurableEffect.safeParse({ id: "forme-a", label: { fr: "A" }, conditions: [], modifiers: [], concentration: false, ends_on: [], token: null, duration: { amount: 10, unit: "minute" }, replaces: ["forme-b", "forme-c"] });
    expect(e.success).toBe(true);
    expect(zDurableEffect.safeParse({ id: "forme-a", label: { fr: "A" }, conditions: [], modifiers: [], concentration: false, ends_on: [], token: null, duration: { amount: 10, unit: "minute" }, replaces: [] }).success).toBe(false);
  });
});

describe("le déclencheur après un sort qui soigne (`heals`)", () => {
  it("seulement un sort qui rend des points de vie, par un emplacement", () => {
    const t = { on: "spell_cast" as const, with_slot: true, heals: true as const };
    expect(spellCastMatches(t, { school: "Abjuration", slotLevel: 1, heals: true })).toBe(true);
    expect(spellCastMatches(t, { school: "Evocation", slotLevel: 1 })).toBe(false);
    expect(spellCastMatches(t, { school: "Abjuration", slotLevel: 0, heals: true })).toBe(false);
  });
});
