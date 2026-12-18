import { describe, expect, it } from "vitest";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import type { PlayerCombatParticipant } from "@/src/core/rules/combatPlayerView";
import { abriAffiche, abriLuSurLePlan, abriLuSurLePlanJoueur, cleDAbri, compteParSorte, coverDuChoix, lireObstacles, memesObstacles, peindreCase } from "./obstaclesPlan";

const ligne = (id: string, x: number | null, y: number | null, extra: Partial<CombatParticipantRow> = {}) =>
  ({ id, pos_x: x, pos_y: y, hp_current: 10, conditions: [], ...extra }) as unknown as CombatParticipantRow;

describe("peindreCase", () => {
  it("pose une case sans toucher à la liste d'origine", () => {
    const avant = [{ c: 0, r: 0, k: "wall" as const }];
    const apres = peindreCase(avant, 1, 0, "half");
    expect(apres).toHaveLength(2);
    expect(avant).toHaveLength(1);
  });
  it("une autre sorte remplace celle de la case", () => {
    expect(peindreCase([{ c: 2, r: 2, k: "wall" }], 2, 2, "difficult")).toEqual([{ c: 2, r: 2, k: "difficult" }]);
  });
  it("la gomme retire la case, et ne fait rien sur une case vide", () => {
    expect(peindreCase([{ c: 2, r: 2, k: "wall" }], 2, 2, "erase")).toEqual([]);
    expect(peindreCase([{ c: 2, r: 2, k: "wall" }], 5, 5, "erase")).toEqual([{ c: 2, r: 2, k: "wall" }]);
  });
  it("repeindre la même sorte ne duplique pas", () => {
    expect(peindreCase([{ c: 1, r: 1, k: "half" }], 1, 1, "half")).toEqual([{ c: 1, r: 1, k: "half" }]);
  });
});

describe("lireObstacles, memesObstacles, compteParSorte", () => {
  it("une donnée illisible se lit vide", () => {
    expect(lireObstacles("n'importe quoi")).toEqual([]);
    expect(lireObstacles([{ c: 1, r: 2, k: "wall" }])).toEqual([{ c: 1, r: 2, k: "wall" }]);
  });
  it("l'ordre ne compte pas", () => {
    const a = [{ c: 0, r: 0, k: "wall" as const }, { c: 1, r: 0, k: "half" as const }];
    expect(memesObstacles(a, [a[1], a[0]])).toBe(true);
    expect(memesObstacles(a, [a[0]])).toBe(false);
  });
  it("compte chaque sorte", () => {
    expect(compteParSorte([{ c: 0, r: 0, k: "wall" }, { c: 1, r: 0, k: "wall" }, { c: 2, r: 0, k: "difficult" }])).toEqual({ wall: 2, three_quarters: 0, half: 0, difficult: 1, water: 0, sheer: 0, void: 0, low: 0, high: 0, trap: 0 });
  });
});

describe("abriLuSurLePlan", () => {
  // Cases de 1,50 m : l'attaquant en (0,0) m, la cible en (6,0) m ; la case c=2 (de 3 à 4,5 m) est sur la ligne à r=0 (y=0 est au bord : on tire à 0,75).
  const a = ligne("a", 0.75, 0.75);
  const c = ligne("c", 6.75, 0.75);
  it("un mur sur la ligne : abri total", () => {
    expect(abriLuSurLePlan([{ c: 2, r: 0, k: "wall" }], [a, c], "a", "c")).toBe("total");
  });
  it("une caisse (abri partiel) : abri partiel", () => {
    expect(abriLuSurLePlan([{ c: 2, r: 0, k: "half" }], [a, c], "a", "c")).toBe("half");
  });
  it("une autre créature debout sur la ligne donne l'abri partiel, pas une créature à terre", () => {
    const milieu = ligne("m", 3.75, 0.75);
    expect(abriLuSurLePlan([], [a, c, milieu], "a", "c")).toBe("half");
    expect(abriLuSurLePlan([], [a, c, { ...milieu, conditions: ["prone"] } as CombatParticipantRow], "a", "c")).toBe("none");
  });
  it("un jeton non posé : rien ne se mesure", () => {
    expect(abriLuSurLePlan([], [a, ligne("c", null, null)], "a", "c")).toBeNull();
    expect(abriLuSurLePlan([], [a], "a", "inconnu")).toBeNull();
  });
});

describe("le choix du MJ", () => {
  it("auto : rien dans le corps", () => {
    expect(coverDuChoix("auto")).toBeUndefined();
  });
  it("ignorer, ajouter : le champ cover du corps", () => {
    expect(coverDuChoix("ignorer")).toBe("none");
    expect(coverDuChoix("half")).toBe("half");
    expect(coverDuChoix("three_quarters")).toBe("three_quarters");
  });
  it("l'abri affiché suit le choix, sauf un mur qu'aucun choix n'efface", () => {
    expect(abriAffiche("half", "auto")).toBe("half");
    expect(abriAffiche("half", "ignorer")).toBe("none");
    expect(abriAffiche("none", "three_quarters")).toBe("three_quarters");
    expect(abriAffiche("total", "ignorer")).toBe("total");
  });
  it("les clés de libellé", () => {
    expect(["none", "half", "three_quarters", "total"].map((n) => cleDAbri(n as never))).toEqual(["aucun", "partiel", "important", "total"]);
  });
});

describe("abriLuSurLePlanJoueur (aperçu de la joueuse)", () => {
  const vue = (id: string, x: number, extra: Partial<PlayerCombatParticipant> = {}) => ({ id, label: id, entityId: null, conditions: [], wound: null, position: { x, y: 0.75 }, ...extra }) as unknown as PlayerCombatParticipant;
  it("lit la caisse entre elle et le worg ; un jeton non posé ne mesure rien", () => {
    const lignes = [vue("moi", 0.75), vue("worg", 6.75)];
    expect(abriLuSurLePlanJoueur([{ c: 2, r: 0, k: "half" }], lignes, "moi", "worg")).toBe("half");
    expect(abriLuSurLePlanJoueur([{ c: 2, r: 0, k: "wall" }], lignes, "moi", "worg")).toBe("total");
    expect(abriLuSurLePlanJoueur([], [vue("moi", 0.75), vue("worg", 6.75, { position: null })], "moi", "worg")).toBeNull();
  });
  it("une créature debout sur la ligne abrite ; à terre ou abattue, non", () => {
    const debout = [vue("moi", 0.75), vue("gob", 3.75), vue("worg", 6.75)];
    expect(abriLuSurLePlanJoueur([], debout, "moi", "worg")).toBe("half");
    expect(abriLuSurLePlanJoueur([], [vue("moi", 0.75), vue("gob", 3.75, { conditions: ["prone"] }), vue("worg", 6.75)], "moi", "worg")).toBe("none");
    expect(abriLuSurLePlanJoueur([], [vue("moi", 0.75), vue("gob", 3.75, { wound: "down" }), vue("worg", 6.75)], "moi", "worg")).toBe("none");
  });
});
