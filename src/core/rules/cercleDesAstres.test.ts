import { describe, expect, it } from "vitest";
import { characterSheet, fabriqueTenu, type ActiveEffect, type CharacterBuild, type ResolvedRuleset } from "./sheet";
import { ciblesDeLaSuite, proposalsAfterSpell, spellCastMatches } from "./afterSpell";
import { zActivationBlockData } from "../schemas/rule-blocks/playable";
import { concentrationCheck } from "./spellCast";
import { grantedFeatureSpells } from "./subclass";
import { ligneFabriquee } from "./durableEffects";
import { objetALacherDuSac } from "./desarmement";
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

describe("les cibles en pastilles après un sort (`ciblesDeLaSuite`)", () => {
  const creatures = [
    { id: "orc", label: "Orc", camp: "enemy" as const, pos: { x: 3, y: 0 } },
    { id: "moi", label: "Liriel", camp: "ally" as const, pos: { x: 0, y: 0 } },
    { id: "loin", label: "Brann", camp: "ally" as const, pos: { x: 20, y: 0 } },
    { id: "ysolde", label: "Ysolde", camp: "ally" as const, pos: { x: 6, y: 0 } },
    { id: "hors", label: "Ombre", camp: "enemy" as const, pos: null },
  ];
  it("moi d'abord, puis les alliés, puis les autres, à 9 m au plus", () => {
    expect(ciblesDeLaSuite(creatures, "moi", 9).map((c) => c.id)).toEqual(["moi", "ysolde", "orc"]);
  });
  it("sans plan, toutes", () => {
    const sansPlan = creatures.map((c) => ({ ...c, pos: null }));
    expect(ciblesDeLaSuite(sansPlan, "moi", 9).map((c) => c.id)).toEqual(["moi", "loin", "ysolde", "orc", "hors"]);
  });
  it("le soin propose sa cible et sa portée", () => {
    const features = [{ key: "astres", label: "Forme stellaire", activation: zActivationBlockData.parse({ activations: [{ id: "coupe", label: { fr: "Coupe" }, cost: { action: "none", resources: [] }, trigger: { on: "spell_cast", with_slot: true, heals: true }, targets: { kind: "creature", range: { value: 9, unit: "m" }, self_if_none: true }, effects: [], variants: null }], durable_effects: [] }) }];
    expect(proposalsAfterSpell(features, { school: "Abjuration", slotLevel: 1, heals: true })).toEqual([
      { ruleKey: "astres", activationId: "coupe", label: "Coupe", featureLabel: "Forme stellaire", apresUnSoin: true, cible: { porteeM: 9, soiFauteDeCible: true } },
    ]);
  });
});

describe("un sort accordé tant qu'un objet fabriqué est tenu (`while_holding`)", () => {
  const rsCarte: ResolvedRuleset = {
    classes: rs.classes,
    features: { carte: { key: "carte", label: "Carte", source: "subclass:astres", modifiers: [], spells: grantedFeatureSpells([{ key: "trait-lumineux", at_level: 3, always_prepared: true, while_holding: { rule: "carte", effect: "carte-e" } }], undefined) } },
  };
  const ligne = (enMain: boolean) => ({ key: "l1", label: "Carte", equipped: enMain, modifiers: [], ...fabriqueTenu({ equipped: enMain, slot: "off_hand", crafted: { rule: "carte", effect: "carte-e" } }) });
  it("en main : accordé ; rangé, perdu : non", () => {
    expect(characterSheet(build(14), rsCarte, [ligne(true)], []).grantedSpells.map((g) => g.key)).toEqual(["trait-lumineux"]);
    expect(characterSheet(build(14), rsCarte, [ligne(false)], []).grantedSpells).toEqual([]);
    expect(characterSheet(build(14), rsCarte, [], []).grantedSpells).toEqual([]);
  });
  it("rangé : le sort reste visible, grisé, avec l'aptitude qui l'accorde", () => {
    expect(characterSheet(build(14), rsCarte, [ligne(false)], []).sortsATenir).toEqual([{ key: "trait-lumineux", featureKey: "carte", label: "Carte" }]);
    expect(characterSheet(build(14), rsCarte, [ligne(true)], []).sortsATenir).toBeUndefined();
  });
  it("l'objet fabriqué naît en main quand l'effet le dit", () => {
    const e = { objetAFabriquer: { ac: 11, hp: 1, enMain: true as const }, label: "Carte", effectId: "carte-e" } as unknown as Parameters<typeof ligneFabriquee>[0];
    expect(ligneFabriquee(e, { id: "x", ruleKey: "carte" })).toMatchObject({ equipped: true, slot: "off_hand", crafted: { rule: "carte", effect: "carte-e" } });
  });
});

describe("ce qu'un Désarmement fait lâcher (`objetALacherDuSac`)", () => {
  const arme = (i: { id: string }) => i.id.startsWith("epee");
  it("l'arme tenue d'abord, sinon l'objet tenu en main, sinon rien", () => {
    const carte = { id: "carte", equipped: true, slot: "off_hand" };
    const armure = { id: "cuir", equipped: true, slot: "armor" };
    expect(objetALacherDuSac([carte, { id: "epee", equipped: true, slot: "main_hand" }], arme)?.id).toBe("epee");
    expect(objetALacherDuSac([armure, carte], arme)?.id).toBe("carte");
    expect(objetALacherDuSac([armure, { ...carte, equipped: false }], arme)).toBeNull();
  });
});
