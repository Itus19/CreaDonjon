import { describe, expect, it } from "vitest";
import { sousFormeGazeuse } from "./formeGazeuse";

describe("V4-195 (Forme gazeuse) — qui est un nuage de brume", () => {
  it("l'état du sort le dit, d'où qu'il vienne (ligne de combat ou effets du personnage)", () => {
    expect(sousFormeGazeuse(["forme_gazeuse"])).toBe(true);
    expect(sousFormeGazeuse(["prone"])).toBe(false);
    expect(sousFormeGazeuse([])).toBe(false);
  });
});
