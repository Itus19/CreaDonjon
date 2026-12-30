import { describe, expect, it } from "vitest";
import { souffleDuDragonPorte } from "./souffleDuDragonPorte";

describe("Souffle du dragon : la créature menée par le moteur exhale (V4-195)", () => {
  const porte = { tokenGrants: "dragon-s-breath-exhale-fire", tokenUsesLeft: 1, tokenValues: { dice: 4, dc: 14 } };
  it("le jeton devient une capacité à sauvegarde : Cône de 4,50 m, JS de Dextérité, moitié sur une réussite", () => {
    expect(souffleDuDragonPorte([porte])).toEqual({
      name: "Souffle du dragon",
      ability: "dex",
      dc: 14,
      zone: { shape: "cone", size: 4.5, origin: "self" },
      failDamage: { count: 4, faces: 6, bonus: 0, type: "fire" },
      failCondition: null,
      halfOnSuccess: true,
    });
  });
  it("rien sans le jeton, avec un autre jeton ou sans valeurs figées", () => {
    expect(souffleDuDragonPorte([])).toBeNull();
    expect(souffleDuDragonPorte([{ ...porte, tokenGrants: "autre" }])).toBeNull();
    expect(souffleDuDragonPorte([{ ...porte, tokenValues: {} }])).toBeNull();
  });
});
