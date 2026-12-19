import { describe, expect, it } from "vitest";
import { budgetForTurn, grantTurnBudget, type TurnBudget } from "./turnBudget";
import { actionEpuisee, bonusUtile, depenserGeste, estFinDeTour, resteDuTour, suiteDuTour, tourDuPjFini } from "./tourSolo";

const STAMP = "3:0";
const neuf = (): TurnBudget => budgetForTurn(undefined, STAMP);

describe("V4-64 — un geste du tour solo", () => {
  it("la première attaque ouvre l'action Attaque, la seconde la consomme (Attaque supplémentaire)", () => {
    const un = depenserGeste(neuf(), { kind: "attack" }, 2);
    expect(un.over).toBe(false);
    expect(un.budget).toMatchObject({ action: 0, attacks: 1, gestures: 1 });
    expect(actionEpuisee(un.budget)).toBe(false);
    const deux = depenserGeste(un.budget, { kind: "attack" }, 2);
    expect(deux.over).toBe(false);
    expect(deux.budget).toMatchObject({ action: 0, attacks: 0, gestures: 2 });
    expect(actionEpuisee(deux.budget)).toBe(true);
  });

  it("une troisième attaque est signalée hors budget, jamais refusée", () => {
    let b = neuf();
    for (let i = 0; i < 2; i++) b = depenserGeste(b, { kind: "attack" }, 2).budget;
    const trois = depenserGeste(b, { kind: "attack" }, 2);
    expect(trois.over).toBe(true);
    expect(trois.budget.gestures).toBe(3);
  });

  it("une attaque avec une arme Légère ouvre l'attaque en plus, payée en action bonus", () => {
    const un = depenserGeste(neuf(), { kind: "attack", light: "weapon" }, 1);
    expect(un.budget.lightAttack).toBe(true);
    const enPlus = depenserGeste(un.budget, { kind: "attack", light: "extra" }, 1);
    expect(enPlus.over).toBe(false);
    expect(enPlus.budget).toMatchObject({ bonus: 0, lightAttack: false });
  });

  it("l'attaque en plus sans attaque Légère avant est signalée", () => {
    expect(depenserGeste(neuf(), { kind: "attack", light: "extra" }, 1).over).toBe(true);
  });

  it("une action bonus et une action dans le même tour ; une seconde action est hors budget", () => {
    const bonus = depenserGeste(neuf(), { kind: "bonus" }, 1);
    expect(bonus.over).toBe(false);
    const action = depenserGeste(bonus.budget, { kind: "action" }, 1);
    expect(action.over).toBe(false);
    const encore = depenserGeste(action.budget, { kind: "action" }, 1);
    expect(encore.over).toBe(true);
  });

  it("un sort à l'action paie l'action Magie, jamais l'action accordée par Sursaut d'action", () => {
    const sursaut = grantTurnBudget(neuf(), { kind: "action", amount: 1, notMagic: true });
    const sort = depenserGeste(sursaut, { kind: "magic" }, 1);
    expect(sort.over).toBe(false);
    expect(depenserGeste(sort.budget, { kind: "magic" }, 1).over).toBe(true);
  });

  it("un geste libre ne dépense rien mais compte comme geste", () => {
    const libre = depenserGeste(neuf(), { kind: "none" }, 1);
    expect(libre.over).toBe(false);
    expect(libre.budget).toMatchObject({ action: 1, bonus: 1, gestures: 1 });
  });
});

describe("V4-64 — la suite d'un tour", () => {
  it("un geste déjà joué dans ce tour fait du suivant une suite (Annuler ce tour remonte au premier)", () => {
    expect(suiteDuTour(undefined, STAMP)).toBe(false);
    expect(suiteDuTour(neuf(), STAMP)).toBe(false);
    const joue = depenserGeste(neuf(), { kind: "attack" }, 2).budget;
    expect(suiteDuTour(joue, STAMP)).toBe(true);
    // Le round a changé : un tour neuf commence.
    expect(suiteDuTour(joue, "4:0")).toBe(false);
  });

  it("une activation de la fiche (aucun geste compté) ne fait pas d'une phrase une suite", () => {
    const fiche = { ...neuf(), bonus: 0 };
    expect(suiteDuTour(fiche, STAMP)).toBe(false);
  });
});

describe("V4-64 — la fin du tour", () => {
  const sansBonus = { attaqueEnPlus: false, autres: 0 };

  it("finit dès que l'action est dépensée, s'il ne reste aucune action bonus utile", () => {
    const b = depenserGeste(neuf(), { kind: "attack" }, 1).budget;
    expect(tourDuPjFini(b, { finDemandee: false, bonus: sansBonus, adversairesDebout: 1 })).toBe(true);
  });

  it("continue après la première de deux attaques", () => {
    const b = depenserGeste(neuf(), { kind: "attack" }, 2).budget;
    expect(tourDuPjFini(b, { finDemandee: false, bonus: sansBonus, adversairesDebout: 1 })).toBe(false);
  });

  it("continue quand une action bonus utile reste (Second souffle, Ruse)", () => {
    const b = depenserGeste(neuf(), { kind: "attack" }, 1).budget;
    expect(tourDuPjFini(b, { finDemandee: false, bonus: { attaqueEnPlus: false, autres: 1 }, adversairesDebout: 1 })).toBe(false);
  });

  it("continue quand l'attaque en plus d'une arme Légère est ouverte et que la seconde arme est en main", () => {
    const b = depenserGeste(neuf(), { kind: "attack", light: "weapon" }, 1).budget;
    expect(bonusUtile(b, { attaqueEnPlus: true, autres: 0 })).toBe(true);
    expect(bonusUtile(b, { attaqueEnPlus: false, autres: 0 })).toBe(false);
    expect(tourDuPjFini(b, { finDemandee: false, bonus: { attaqueEnPlus: true, autres: 0 }, adversairesDebout: 1 })).toBe(false);
  });

  it("finit quand l'action et l'action bonus sont dépensées", () => {
    let b = depenserGeste(neuf(), { kind: "attack", light: "weapon" }, 1).budget;
    b = depenserGeste(b, { kind: "attack", light: "extra" }, 1).budget;
    expect(tourDuPjFini(b, { finDemandee: false, bonus: { attaqueEnPlus: true, autres: 3 }, adversairesDebout: 1 })).toBe(true);
  });

  it("un geste libre seul laisse le tour ouvert ; « je finis mon tour » le ferme", () => {
    const b = depenserGeste(neuf(), { kind: "none" }, 1).budget;
    expect(tourDuPjFini(b, { finDemandee: false, bonus: sansBonus, adversairesDebout: 1 })).toBe(false);
    expect(tourDuPjFini(b, { finDemandee: true, bonus: sansBonus, adversairesDebout: 1 })).toBe(true);
  });

  it("à terre, le jet contre la mort est tout le tour", () => {
    const b = depenserGeste(neuf(), { kind: "none" }, 1).budget;
    expect(tourDuPjFini(b, { finDemandee: false, bonus: sansBonus, adversairesDebout: 1, pjATerre: true })).toBe(true);
  });

  it("finit quand plus aucun adversaire n'est debout", () => {
    const b = depenserGeste(neuf(), { kind: "attack" }, 2).budget;
    expect(tourDuPjFini(b, { finDemandee: false, bonus: sansBonus, adversairesDebout: 0 })).toBe(true);
  });

  it("une action hors budget ne rouvre rien : le tour finit", () => {
    let b = depenserGeste(neuf(), { kind: "action" }, 1).budget;
    b = depenserGeste(b, { kind: "action" }, 1).budget;
    expect(tourDuPjFini(b, { finDemandee: false, bonus: sansBonus, adversairesDebout: 1 })).toBe(true);
  });
});

describe("V4-64 — « je finis mon tour »", () => {
  it.each(["Je finis mon tour", "je termine mon tour.", "Fin de mon tour", "fin du tour", "je passe mon tour", "Je passe", "j'attends", "J’attends la suite"])("reconnaît « %s »", (t) => {
    expect(estFinDeTour(t)).toBe(true);
  });
  it.each(["je passe derrière le comptoir", "j'attaque le garde", "je finis le gobelin", "j'attends qu'il approche pour frapper"])("ne prend pas « %s » pour une fin de tour", (t) => {
    expect(estFinDeTour(t)).toBe(false);
  });
});

describe("V4-64 — ce qui reste du tour", () => {
  it("compte l'action, l'action bonus, les attaques et les mètres", () => {
    let b = depenserGeste(neuf(), { kind: "attack" }, 2).budget;
    b = { ...b, moved: 4.5 };
    expect(resteDuTour(b, 9)).toEqual({ action: false, attaques: 1, bonus: true, metres: 4.5 });
  });
  it("une action accordée (Sursaut d'action) compte comme action", () => {
    const b = grantTurnBudget({ ...neuf(), action: 0 }, { kind: "action", amount: 1, notMagic: true });
    expect(resteDuTour(b, 9).action).toBe(true);
  });
  it("les mètres ne descendent jamais sous zéro", () => {
    expect(resteDuTour({ ...neuf(), moved: 12 }, 9).metres).toBe(0);
  });
});

describe("V4-125 : un geste permis en action bonus (Ruse, Mains lestes)", () => {
  const neuf = { at: "t", action: 1, bonus: 1, attacks: 0, extraNotMagic: 0 };
  it("l'action d'abord, l'action bonus quand l'action est épuisée", () => {
    expect(depenserGeste(neuf, { kind: "action", enBonusSi: true }, 1).budget).toMatchObject({ action: 0, bonus: 1 });
    const apres = depenserGeste(neuf, { kind: "action" }, 1).budget;
    const r = depenserGeste(apres, { kind: "action", enBonusSi: true }, 1);
    expect(r.budget).toMatchObject({ action: 0, bonus: 0 });
    expect(r.over).toBe(false);
  });
  it("sans la permission, l'action dépasse", () => {
    const apres = depenserGeste(neuf, { kind: "action" }, 1).budget;
    expect(depenserGeste(apres, { kind: "action" }, 1).over).toBe(true);
  });
});

describe("V4-195 — Hâte : l'action en plus, limitée", () => {
  const sansBonus = { attaqueEnPlus: false, autres: 0 };

  it("l'action épuisée, une attaque de plus se paie par l'action de Hâte : une seule attaque ; l'appelant la date", () => {
    let b = depenserGeste(neuf(), { kind: "attack", actionLimitee: true }, 2).budget;
    const deux = depenserGeste(b, { kind: "attack", actionLimitee: true }, 2);
    expect(deux.actionLimitee).toBeUndefined();
    b = deux.budget;
    expect(tourDuPjFini(b, { finDemandee: false, bonus: sansBonus, adversairesDebout: 1, actionLimitee: true })).toBe(false);
    const hate = depenserGeste(b, { kind: "attack", actionLimitee: true }, 2);
    expect(hate.over).toBe(false);
    expect(hate.actionLimitee).toBe(true);
    expect(hate.budget).toMatchObject({ attacks: 0, gestures: 3 });
    // Datée, elle n'est plus offerte : le tour finit, une autre attaque dépasse.
    expect(tourDuPjFini(hate.budget, { finDemandee: false, bonus: sansBonus, adversairesDebout: 1 })).toBe(true);
    expect(depenserGeste(hate.budget, { kind: "attack" }, 2).over).toBe(true);
  });

  it("un geste hors de la liste (la Magie) ne la prend pas", () => {
    const b = depenserGeste(neuf(), { kind: "magic" }, 1).budget;
    expect(depenserGeste(b, { kind: "magic", actionLimitee: true }, 1).over).toBe(true);
  });
});
