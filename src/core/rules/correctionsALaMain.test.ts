import { describe, expect, it } from "vitest";
import { decrireCorrection, rendreAuTour } from "./correctionsALaMain";
import { spendTurnBudget, budgetForTurn } from "./turnBudget";
import type { TurnUsage } from "./rollWindow";

const stamp = "2:1";
const depense = (): TurnUsage => {
  let budget = budgetForTurn(undefined, stamp);
  budget = spendTurnBudget(budget, "attack", 2).budget;
  budget = spendTurnBudget(budget, "attack", 2).budget;
  budget = spendTurnBudget(budget, "bonus", 2).budget;
  return { reaction_at: "2:0", once: { "rage:entrer": stamp }, budget: { ...budget, moved: 9 } };
};

describe("rendreAuTour (V4-160)", () => {
  it("rendre l'action rouvre l'action Attaque : un bouton d'action se rejoue ce tour", () => {
    const u = rendreAuTour(depense(), "action", stamp);
    expect(u.budget?.action).toBe(1);
    expect(u.budget?.attacks).toBe(0);
    // Le reste du tour est intact.
    expect(u.budget?.bonus).toBe(0);
    expect(u.budget?.moved).toBe(9);
    expect(spendTurnBudget(u.budget!, "action", 1).over).toBe(false);
  });

  it("rendre l'action bonus, la réaction, le mouvement", () => {
    expect(rendreAuTour(depense(), "bonus", stamp).budget?.bonus).toBe(1);
    expect(rendreAuTour(depense(), "reaction", stamp).reaction_at).toBeNull();
    expect(rendreAuTour(depense(), "movement", stamp).budget?.moved).toBe(0);
  });

  it("ne donne jamais plus qu'un tour neuf : rendre une action non dépensée ne change rien", () => {
    const neuf: TurnUsage = { reaction_at: null, once: {} };
    expect(rendreAuTour(neuf, "action", stamp).budget).toMatchObject({ at: stamp, action: 1, bonus: 1, attacks: 0 });
  });

  it("un budget d'un autre tour repart neuf (le tour a changé)", () => {
    const vieux = { ...depense(), budget: { ...depense().budget!, at: "1:1" } };
    expect(rendreAuTour(vieux, "bonus", stamp).budget).toMatchObject({ at: stamp, action: 1, bonus: 1, attacks: 0 });
  });

  it("garde les usages datés (une fois par tour)", () => {
    expect(rendreAuTour(depense(), "action", stamp).once).toEqual({ "rage:entrer": stamp });
  });
});

describe("decrireCorrection", () => {
  it("dit ce qui change, marqué « à la main »", () => {
    expect(decrireCorrection("Brunhild", { kind: "hp", value: 25 }, 30)).toBe("À la main : PV de Brunhild, 30 → 25.");
    expect(decrireCorrection("Gobelin 1", { kind: "ac", value: 17 }, 15)).toBe("À la main : CA de Gobelin 1 pour ce combat, 15 → 17.");
    expect(decrireCorrection("Brunhild", { kind: "restore", what: "reaction" }, null)).toBe("À la main : Brunhild retrouve sa réaction.");
  });
});
