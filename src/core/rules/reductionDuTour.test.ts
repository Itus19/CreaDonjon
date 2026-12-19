import { describe, expect, it } from "vitest";
import { EMPTY_TURN_USAGE } from "./rollWindow";
import { cleDeReduction, reductionsDuTour } from "./reductionDuTour";

const feu = { type: "fire", count: 1, faces: 4, label: "Résistance (feu)" };

describe("reductionsDuTour (V4-195, Résistance une fois par tour)", () => {
  it("premier coup de feu du tour : la réduction joue et se note", () => {
    const r = reductionsDuTour({ reductions: [feu], usage: EMPTY_TURN_USAGE, stamp: "2:1", typesSubis: ["Fire"] });
    expect(r.gardees).toEqual([feu]);
    expect(r.usage?.once[cleDeReduction("fire")]).toBe("2:1");
  });

  it("deuxième coup au même tour : plus de réduction ; au tour suivant, elle revient", () => {
    const usage = { ...EMPTY_TURN_USAGE, once: { [cleDeReduction("fire")]: "2:1" } };
    expect(reductionsDuTour({ reductions: [feu], usage, stamp: "2:1", typesSubis: ["fire"] }).gardees).toEqual([]);
    expect(reductionsDuTour({ reductions: [feu], usage, stamp: "2:2", typesSubis: ["fire"] }).gardees).toEqual([feu]);
  });

  it("des dégâts d'un autre type n'emploient pas la réduction", () => {
    const r = reductionsDuTour({ reductions: [feu], usage: EMPTY_TURN_USAGE, stamp: "2:1", typesSubis: ["cold"] });
    expect(r).toEqual({ gardees: [], usage: null });
  });

  it("hors combat rien n'est compté ; sans types connus, le filtre seul", () => {
    expect(reductionsDuTour({ reductions: [feu], usage: EMPTY_TURN_USAGE, stamp: null, typesSubis: ["fire"] })).toEqual({ gardees: [feu], usage: null });
    expect(reductionsDuTour({ reductions: [feu], usage: EMPTY_TURN_USAGE, stamp: "1:0" })).toEqual({ gardees: [feu], usage: null });
  });
});
