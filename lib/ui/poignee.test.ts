import { describe, expect, it } from "vitest";
import { borner, fractionDepuisPointeur, lirePosition, pasDeClavier } from "./poignee";

describe("la poignée à glisser (V4-158)", () => {
  it("borne une valeur : ni l'un ni l'autre des deux côtés ne disparaît", () => {
    expect(borner(0.05, 0.2, 0.8)).toBe(0.2);
    expect(borner(0.95, 0.2, 0.8)).toBe(0.8);
    expect(borner(0.5, 0.2, 0.8)).toBe(0.5);
  });

  it("traduit la position du pointeur en fraction de la hauteur, bornée", () => {
    expect(fractionDepuisPointeur({ y: 300, haut: 100, hauteur: 400 }, 0.2, 0.8)).toBe(0.5);
    expect(fractionDepuisPointeur({ y: 0, haut: 100, hauteur: 400 }, 0.2, 0.8)).toBe(0.2);
    expect(fractionDepuisPointeur({ y: 900, haut: 100, hauteur: 400 }, 0.2, 0.8)).toBe(0.8);
  });

  it("une hauteur nulle ne divise pas par zéro : la valeur de départ est rendue au plus proche borne", () => {
    expect(fractionDepuisPointeur({ y: 10, haut: 0, hauteur: 0 }, 0.2, 0.8)).toBe(0.2);
  });

  it("relit la position retenue, et retombe sur la valeur par défaut si elle est absente ou illisible", () => {
    expect(lirePosition("0.6", 0.5, 0.2, 0.8)).toBe(0.6);
    expect(lirePosition(null, 0.5, 0.2, 0.8)).toBe(0.5);
    expect(lirePosition("abc", 0.5, 0.2, 0.8)).toBe(0.5);
    expect(lirePosition("Infinity", 0.5, 0.2, 0.8)).toBe(0.5);
  });

  it("une position retenue hors bornes (bornes changées depuis) est ramenée dans les bornes", () => {
    expect(lirePosition("0.95", 0.5, 0.2, 0.8)).toBe(0.8);
    expect(lirePosition("0.01", 0.5, 0.2, 0.8)).toBe(0.2);
  });

  it("le clavier : flèches par pas, Début et Fin vont aux bornes", () => {
    expect(pasDeClavier(0.5, "ArrowUp", 0.2, 0.8)).toBeCloseTo(0.45);
    expect(pasDeClavier(0.5, "ArrowDown", 0.2, 0.8)).toBeCloseTo(0.55);
    expect(pasDeClavier(0.22, "ArrowUp", 0.2, 0.8)).toBe(0.2);
    expect(pasDeClavier(0.5, "Home", 0.2, 0.8)).toBe(0.2);
    expect(pasDeClavier(0.5, "End", 0.2, 0.8)).toBe(0.8);
    expect(pasDeClavier(0.5, "a", 0.2, 0.8)).toBeNull();
  });
});
