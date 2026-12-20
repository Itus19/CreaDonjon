import { describe, expect, it } from "vitest";
import { deguisementDe, mimiquesPerceesSansChercher, percePassivement, phraseDeNaturePercee } from "./deguisements";
import type { Illusion } from "./illusion";

const SUCCUBE = {
  creature_type: "Fiend",
  abilities: { cha: 20 },
  skills: [{ name: "Skill: Deception", bonus: 9 }],
  actions: [{ name: "Shape-Shift", text: "The succubus shape-shifts into a Medium or Small Humanoid, or it returns to its true form." }],
};

describe("V4-184 — déguisements hors combat", () => {
  it("un métamorphe en forme humanoïde : DD 10 + Tromperie", () => {
    expect(deguisementDe(SUCCUBE)).toEqual({ dd: 19 });
    expect(deguisementDe({ ...SUCCUBE, skills: { Deception: 6 } })).toEqual({ dd: 16 });
    expect(deguisementDe({ ...SUCCUBE, skills: null })).toEqual({ dd: 15 });
  });

  it("un lycanthrope ou une créature sans Changement de forme n'est pas déguisé", () => {
    expect(deguisementDe({ actions: [{ name: "Shape-Shift", text: "The werewolf shape-shifts into a Large wolf-humanoid hybrid or a Medium wolf, or it returns to its true humanoid form." }] })).toBeNull();
    expect(deguisementDe({ actions: [{ name: "Bite", text: "Melee Attack Roll: +5." }] })).toBeNull();
  });

  it("l'Intuition passive perce à partir du DD", () => {
    expect(percePassivement(19, { dd: 19 })).toBe(true);
    expect(percePassivement(18, { dd: 19 })).toBe(false);
    expect(phraseDeNaturePercee("la voyageuse", "Fiend")).toContain("un fiélon sous une forme d'emprunt");
  });

  it("la Perception passive perce une mimique de la pièce, une fois", () => {
    const mimique = { id: "m", lanceurId: "mimique", engluage: 13, dd: 15, percee: [] as string[], apparence: "un coffre" } as unknown as Illusion;
    expect(mimiquesPerceesSansChercher([mimique], "pj", 15)).toHaveLength(1);
    expect(mimiquesPerceesSansChercher([mimique], "pj", 14)).toHaveLength(0);
    expect(mimiquesPerceesSansChercher([{ ...mimique, percee: ["pj"] }], "pj", 20)).toHaveLength(0);
  });
});
