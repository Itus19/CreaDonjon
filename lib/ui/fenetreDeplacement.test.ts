import { describe, expect, it } from "vitest";
import type { AnnonceDeDeplacement } from "@/src/core/rules/annonceDeDeplacement";
import { causesDistinctes, placementsAPoser, poseDeTeleportation } from "./fenetreDeplacement";

const base: AnnonceDeDeplacement = { cause: "Vague tonnante", cible: "Lin", metres: 3, sens: "eloigner" };

describe("fenêtre de déplacement", () => {
  it("ne garde qu'une fois chaque cause, dans l'ordre", () => {
    expect(causesDistinctes([base, { ...base, cible: "Aria" }, { ...base, cause: "Poussée" }])).toEqual(["Vague tonnante", "Poussée"]);
  });
  it("ne retient que les places calculées", () => {
    expect(placementsAPoser([base, { ...base, placement: "a" }, { ...base, placement: "b" }])).toEqual(["a", "b"]);
    expect(placementsAPoser([base])).toEqual([]);
  });
  it("trouve la téléportation à choisir", () => {
    const pose = { jeton: "j", participantId: "p", porteeM: 9 };
    expect(poseDeTeleportation([base, { ...base, sens: "teleporter", pose }])).toEqual(pose);
    expect(poseDeTeleportation([base])).toBeNull();
  });
});
