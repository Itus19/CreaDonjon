import { describe, expect, it } from "vitest";
import { placeDuMenu } from "./placeDuMenu";

const fenetre = { largeur: 1000, hauteur: 600 };
const bouton = (left: number, top: number) => ({ left, right: left + 100, top, bottom: top + 30 });

describe("placeDuMenu", () => {
  it("s'ouvre vers le bas, aligné sur le début du déclencheur", () => {
    expect(placeDuMenu(bouton(100, 100), fenetre, { hauteur: 240 })).toMatchObject({ top: 134, left: 100, minWidth: 100, maxHeight: 240 });
  });
  it("s'ouvre vers le haut quand le bas manque de place", () => {
    const p = placeDuMenu(bouton(100, 500), fenetre, { hauteur: 240 });
    expect(p).toMatchObject({ bottom: 104, maxHeight: 240 });
    expect(p.top).toBeUndefined();
  });
  it("s'arrête à la place restante dans une fenêtre basse", () => {
    expect(placeDuMenu(bouton(100, 100), { largeur: 1000, hauteur: 260 }, { hauteur: 240 }).maxHeight).toBe(118);
  });
  it("s'aligne sur la fin quand le déclencheur touche le bord droit", () => {
    const p = placeDuMenu(bouton(890, 100), fenetre, { hauteur: 240 });
    expect(p.right).toBe(10);
    expect(p.left).toBeUndefined();
  });
  it("un menu aligné sur la fin ne sort pas à gauche", () => {
    expect(placeDuMenu({ left: 10, right: 40, top: 100, bottom: 130 }, fenetre, { hauteur: 200, largeur: 160, aligne: "fin" })).toMatchObject({ left: 10 });
    expect(placeDuMenu(bouton(500, 100), fenetre, { hauteur: 200, largeur: 160, aligne: "fin" })).toMatchObject({ right: 400 });
  });
});
