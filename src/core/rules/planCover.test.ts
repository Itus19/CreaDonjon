import { describe, expect, it } from "vitest";
import type { PlanFurniture, SpacePlan } from "../worldgen/spacePlan";
import { coverAcBonus, coverBetween } from "./planCover";

const glyph = { char: "=", ink: "#a0703c", ground: "#2b1d12" };
const meuble = (id: string, x: number, y: number, w: number, d: number, more: Partial<PlanFurniture> = {}): PlanFurniture => ({
  id, landmark: id, x, y, w, d, blocksSight: false, cover: "half", glyph, ...more,
});

/** Une salle de 12 × 8 m ; un comptoir de 4 × 1 m au nord, derrière lequel se tient le tavernier. */
const salle: SpacePlan = {
  width: 12,
  depth: 8,
  exits: [{ to: "dehors", side: "south", at: 5, width: 1.5 }],
  furniture: [meuble("le comptoir", 4, 2, 4, 1)],
  unplaced: [],
};
const tavernier = { x: 6, y: 1 };

describe("l'abri que donne le mobilier (V3.2-127)", () => {
  it("un adversaire derrière un comptoir a un abri demi contre un tir depuis la salle", () => {
    expect(coverBetween(salle, { x: 6, y: 7 }, tavernier)).toBe("half");
    expect(coverAcBonus("half")).toBe(2);
  });

  it("rien entre les deux : aucun abri", () => {
    expect(coverBetween(salle, { x: 1, y: 1 }, tavernier)).toBe("none");
    expect(coverAcBonus("none")).toBe(0);
  });

  it("le meilleur abri traversé l'emporte", () => {
    const plan = { ...salle, furniture: [...salle.furniture, meuble("une armoire", 5, 4, 2, 1, { cover: "three_quarters" })] };
    expect(coverBetween(plan, { x: 6, y: 7 }, tavernier)).toBe("three_quarters");
    expect(coverAcBonus("three_quarters")).toBe(5);
  });

  it("un abri total interdit de viser", () => {
    const plan = { ...salle, furniture: [meuble("un mur de tonneaux", 3, 2, 6, 1, { cover: "total" })] };
    expect(coverBetween(plan, { x: 6, y: 7 }, tavernier)).toBe("total");
    expect(coverAcBonus("total")).toBeNull();
  });

  it("un meuble brisé n'abrite plus", () => {
    const plan = { ...salle, furniture: [meuble("le comptoir", 4, 2, 4, 1, { broken: true })] };
    expect(coverBetween(plan, { x: 6, y: 7 }, tavernier)).toBe("none");
  });

  it("le meuble où se tient l'attaquant ou la cible ne compte pas", () => {
    const table = meuble("une table", 5, 6, 2, 1.5);
    // L'attaquant est monté sur la table : elle ne protège pas la cible.
    expect(coverBetween({ ...salle, furniture: [table] }, { x: 6, y: 6.5 }, tavernier)).toBe("none");
  });
});

describe("l'abri que donne une créature (V3.2-127)", () => {
  const nue: SpacePlan = { ...salle, furniture: [] };
  it("une créature sur la ligne de tir donne un demi-abri", () => {
    expect(coverBetween(nue, { x: 1, y: 5 }, { x: 9, y: 5 }, [{ x: 5, y: 5.3 }])).toBe("half");
  });

  it("une créature à côté de la ligne ne gêne pas", () => {
    expect(coverBetween(nue, { x: 1, y: 5 }, { x: 9, y: 5 }, [{ x: 5, y: 6.5 }])).toBe("none");
  });

  it("une créature derrière la cible, ou derrière le tireur, ne compte pas", () => {
    expect(coverBetween(nue, { x: 1, y: 5 }, { x: 9, y: 5 }, [{ x: 11, y: 5 }, { x: 0, y: 5 }])).toBe("none");
  });

  it("le meilleur abri l'emporte : un meuble trois quarts passe avant la créature", () => {
    const plan = { ...salle, furniture: [meuble("un pilier", 3, 4.5, 1, 1, { cover: "three_quarters" })] };
    expect(coverBetween(plan, { x: 1, y: 5 }, { x: 9, y: 5 }, [{ x: 6, y: 5 }])).toBe("three_quarters");
  });
});
