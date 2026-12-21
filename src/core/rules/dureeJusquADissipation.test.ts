import { describe, expect, it } from "vitest";
import { instantiateDurableEffect } from "./durableEffects";
import type { DurableEffect } from "../schemas/rule-blocks/effectVocabulary";

/**
 * V4-195 (Malédiction) — « au niveau 9, la durée devient jusqu'à dissipation » : la durée timée gagne
 * `permanent_from_slot` ; lancé à ce niveau ou plus haut, l'effet ne s'éteint plus de lui-même.
 */
const malediction: DurableEffect = {
  id: "curse",
  label: { fr: "Malédiction", en: "Curse" },
  conditions: [],
  modifiers: [],
  duration: { unit: "minute", amount: 1, amount_by_slot: [{ from_level: 4, amount: 10 }, { from_level: 7, amount: 1440 }], permanent_from_slot: 9 },
  concentration: true,
  ends_on: [],
  token: null,
};
const poser = (slotLevel: number) => instantiateDurableEffect(malediction, { bearer: "b", source: "s", activationId: "a", round: 1, currentTurn: null, slotLevel });

describe("permanent_from_slot", () => {
  it("sous le niveau, la durée du palier", () => {
    expect(poser(8).remainingRounds).toBe(1440 * 10);
    expect(poser(3).remainingRounds).toBe(10);
  });
  it("au niveau 9, jusqu'à dissipation : aucun compte à rebours", () => {
    expect(poser(9).remainingRounds).toBeNull();
    expect(poser(9).untilTurnEnd).toBeNull();
  });
});
