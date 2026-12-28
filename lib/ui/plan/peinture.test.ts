import { describe, expect, it } from "vitest";
import { bilanDePeinture, peintureChangee, sommeDesBilans } from "./peinture";

const mur = (c: number, r: number) => ({ c, r, k: "wall" });

describe("bilanDePeinture (V4-210)", () => {
  it("compte les cases neuves et les cases effacées", () => {
    expect(bilanDePeinture([mur(0, 0), mur(1, 0)], [mur(1, 0), mur(2, 0), mur(3, 0)])).toEqual({ peintes: 2, effacees: 1 });
  });
  it("compte comme peinte une case qui change de sorte, jamais comme effacée", () => {
    expect(bilanDePeinture([mur(0, 0)], [{ c: 0, r: 0, k: "water" }])).toEqual({ peintes: 1, effacees: 0 });
  });
  it("ne compte rien quand la même case est repeinte pareil, dans un autre ordre", () => {
    const b = bilanDePeinture([mur(0, 0), mur(1, 0)], [mur(1, 0), mur(0, 0)]);
    expect(b).toEqual({ peintes: 0, effacees: 0 });
    expect(peintureChangee(b)).toBe(false);
  });
  it("lit les cases d'un piège, sans sorte", () => {
    expect(bilanDePeinture([{ c: 0, r: 0 }], [{ c: 0, r: 1 }])).toEqual({ peintes: 1, effacees: 1 });
  });
  it("additionne plusieurs pièges peints à la suite", () => {
    expect(sommeDesBilans([{ peintes: 1, effacees: 0 }, { peintes: 2, effacees: 3 }])).toEqual({ peintes: 3, effacees: 3 });
    expect(peintureChangee(sommeDesBilans([]))).toBe(false);
  });
});
