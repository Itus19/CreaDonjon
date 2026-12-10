import { describe, expect, it } from "vitest";
import { actionPrise, EMPTY_TURN_BUDGET, spendTurnBudget } from "./turnBudget";

/**
 * V4-133 (Fusion avec l'ombre, ADR 0161) — « aussitôt après que vous avez
 * entrepris une action, une action Bonus » : le compte du tour dit si un
 * geste vient d'en payer une. Le mouvement et une attaque de plus de la même
 * action Attaque n'en sont pas.
 */
const debut = { ...EMPTY_TURN_BUDGET, at: "1:0" };

describe("actionPrise — le geste vient-il de payer une action ou une action Bonus ?", () => {
  it("l'action, l'action Bonus, la Magie : oui", () => {
    expect(actionPrise(debut, spendTurnBudget(debut, "action", 1).budget)).toBe(true);
    expect(actionPrise(debut, spendTurnBudget(debut, "bonus", 1).budget)).toBe(true);
    expect(actionPrise(debut, spendTurnBudget(debut, "magic", 1).budget)).toBe(true);
  });
  it("la première attaque ouvre l'action Attaque ; la seconde attaque de la même action n'en prend pas une autre", () => {
    const ouverte = spendTurnBudget(debut, "attack", 2).budget;
    expect(actionPrise(debut, ouverte)).toBe(true);
    expect(actionPrise(ouverte, spendTurnBudget(ouverte, "attack", 2).budget)).toBe(false);
  });
  it("rien de payé, ou du mouvement seulement : non", () => {
    expect(actionPrise(debut, spendTurnBudget(debut, "none", 1).budget)).toBe(false);
    expect(actionPrise(debut, { ...debut, moved: 6 })).toBe(false);
  });
});
