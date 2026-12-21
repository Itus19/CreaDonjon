import { describe, expect, it } from "vitest";
import { sortPermisSurLaCible } from "./npcSpells";
import { typeDeCreatureSrd } from "./targetRestriction";

/**
 * V4-180 — un PNJ ne lance un sort au filtre de type (Domination de bête,
 * Immobilisation de personne) que sur une cible dont il connaît le type et
 * qui y entre : le moteur décide pour lui, et ne parie pas sur l'inconnu.
 */
describe("typeDeCreatureSrd", () => {
  it("le nom français ou anglais, avec sa précision, donne la clé du SRD", () => {
    expect(typeDeCreatureSrd("Humanoïde (gobelinoïde)")).toBe("humanoid");
    expect(typeDeCreatureSrd("bête")).toBe("beast");
    expect(typeDeCreatureSrd("Mort-vivant")).toBe("undead");
    expect(typeDeCreatureSrd("Beast")).toBe("beast");
    expect(typeDeCreatureSrd("")).toBeNull();
  });
});

describe("sortPermisSurLaCible", () => {
  const bete = { creature_types: ["beast"] };
  it("sans filtre de type : toujours", () => {
    expect(sortPermisSurLaCible(undefined, null)).toBe(true);
    expect(sortPermisSurLaCible({}, "humanoid")).toBe(true);
  });
  it("un filtre : la cible doit y entrer", () => {
    expect(sortPermisSurLaCible(bete, "beast")).toBe(true);
    expect(sortPermisSurLaCible(bete, "humanoid")).toBe(false);
  });
  it("un type inconnu : le PNJ ne lance pas le sort", () => {
    expect(sortPermisSurLaCible(bete, null)).toBe(false);
  });
  it("un type exclu", () => {
    expect(sortPermisSurLaCible({ exclude_creature_types: ["undead", "construct"] }, "undead")).toBe(false);
    expect(sortPermisSurLaCible({ exclude_creature_types: ["undead"] }, null)).toBe(false);
  });
  it("V4-195 : un état exclu (Motif hypnotique sur une cible aveuglée) : le PNJ ne le lance pas", () => {
    expect(sortPermisSurLaCible({ exclude_conditions: ["blinded"] }, "humanoid", ["blinded"])).toBe(false);
    expect(sortPermisSurLaCible({ exclude_conditions: ["blinded"] }, null, [])).toBe(true);
  });
});
