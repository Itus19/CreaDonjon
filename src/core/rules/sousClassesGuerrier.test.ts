import { describe, expect, it } from "vitest";
import { characterSheet, type CharacterBuild, type ResolvedRuleset } from "./sheet";
import { FEAT_CATEGORIES } from "../schemas/rule-blocks/featBlocks";
import { zChoicesBlockData } from "../schemas/rule-blocks/choices";

// V4-197 — les sous-classes du guerrier du Manuel. Données inventées : aucune règle hors SRD dans le dépôt
// (specs/ruleset-personnel.md §3.4) ; seules les briques que le moteur lit y figurent.

const FIGHTER = { key: "fighter", label: "Guerrier", hitDie: 10, savingThrowProficiencies: ["str", "con"] as const, progression: { 1: { second_wind: 2 }, 3: { des: 4, de: 8 }, 7: { des: 5 }, 10: { de: 10 } } };
const build = (level: number): CharacterBuild => ({
  species: "human",
  classes: [{ key: "fighter", level }],
  abilities: { assigned: { str: 16, dex: 12, con: 14, int: 10, wis: 10, cha: 8 } },
  featureKeys: [],
});
const ruleset: ResolvedRuleset = { classes: { fighter: FIGHTER }, features: {} };

describe("V4-197 — les colonnes atteintes, lues par les formules des activations", () => {
  it("la fiche porte la dernière valeur atteinte de chaque colonne", () => {
    expect(characterSheet(build(3), ruleset, [], []).columns).toEqual({ second_wind: 2, des: 4, de: 8 });
    expect(characterSheet(build(12), ruleset, [], []).columns).toEqual({ second_wind: 2, des: 5, de: 10 });
  });

  it("les manœuvres sont une catégorie de don, choisie par case", () => {
    expect(FEAT_CATEGORIES).toContain("maneuver");
    expect(zChoicesBlockData.safeParse({ grants: [{ id: "m1", label: { fr: "Manœuvre" }, from: { kind: "feat", category: "maneuver" } }, { id: "m4", label: { fr: "Manœuvre" }, at_level: 7, from: { kind: "feat", category: "maneuver" } }] }).success).toBe(true);
  });
});
