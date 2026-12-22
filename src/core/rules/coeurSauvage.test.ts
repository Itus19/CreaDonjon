import { describe, expect, it } from "vitest";
import { characterSheet, type ActiveEffect, type CharacterBuild, type EquippedItem, type ResolvedRuleset } from "./sheet";
import { grantedFeatureSpells } from "./subclass";

// V4-197 (Voie du Cœur sauvage) — les briques génériques lues par la fiche. Données inventées.

const rs: ResolvedRuleset = { classes: { barbarian: { key: "barbarian", label: "Barbare", hitDie: 12, savingThrowProficiencies: ["str", "con"] } }, features: {} };
const build: CharacterBuild = { species: "human", classes: [{ key: "barbarian", level: 14 }], abilities: { assigned: { str: 16, dex: 12, con: 14, int: 10, wis: 12, cha: 8 } }, featureKeys: [] };
const vol: ActiveEffect = {
  key: "faucon",
  label: "Faucon",
  modifiers: [
    {
      target: "speed.fly",
      op: "set",
      formula: { op: "mul", args: [{ op: "ref", name: "speed" }, { op: "sub", args: [{ op: "num", value: 1 }, { op: "ref", name: "armor.worn" }] }] },
      source: "effect:faucon",
      label: "Faucon",
      layer: 7,
    },
  ],
};
const cuir: EquippedItem = { key: "leather", label: "Cuir", equipped: true, armorCategory: "Light", modifiers: [{ target: "ac", op: "set", value: 11, layer: 6, source: "item:leather", label: "Cuir" }] };

describe("une vitesse « sans armure » (`armor.worn`)", () => {
  it("le vol égal à la Vitesse sans armure, rien en armure", () => {
    expect(characterSheet(build, rs, [], [vol]).speeds.fly?.value).toBe(30);
    expect(characterSheet(build, rs, [cuir], [vol]).speeds.fly).toBeUndefined();
  });
});

describe("un sort accordé seulement en rituel", () => {
  it("garde `ritual_only` jusqu'à la fiche", () => {
    expect(grantedFeatureSpells([{ key: "speak-with-animals", at_level: 3, always_prepared: true, ability: "wis", ritual_only: true }], "barbarian")[0]).toMatchObject({ key: "speak-with-animals", ritualOnly: true, ability: "wis" });
  });
});
