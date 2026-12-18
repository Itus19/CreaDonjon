import { describe, expect, it } from "vitest";
import { contenanceDesModificateurs, poidsPorteAvecContenants, totalCarriedWeight } from "./encumbrance";
import type { InventoryItem } from "../schemas/blocks/inventory";

/** V4-116 (G1, « contenir ») — le Sac sans fond du SRD 5.2.1 : 500 lb, 15 lb quel que soit son contenu. */
const items: InventoryItem[] = [
  { id: "sac", qty: 1, ref: { kind: "rule", key: "bag-of-holding" } },
  { id: "lingots", qty: 10, label: "Lingot de fer", weight: { value: 10, unit: "lb" } },
  { id: "corde", qty: 1, label: "Corde", weight: { value: 5, unit: "lb" } },
];
const poids = { "bag-of-holding": 15 };

describe("V4-116 — le Sac sans fond garde son poids propre", () => {
  it("la contenance se lit dans les modificateurs de l'objet", () => {
    expect(contenanceDesModificateurs([{ target: "contain.lb", op: "set", value: 500 }])).toBe(500);
    expect(contenanceDesModificateurs([{ target: "ac", op: "add", value: 1 }])).toBeNull();
  });

  it("ce qui est dans le sac ne pèse pas ; le sac pèse 15 lb", () => {
    expect(totalCarriedWeight(items, poids)).toBe(120);
    expect(poidsPorteAvecContenants(items, poids, [{ id: "sac", contains: ["lingots"] }], { sac: 500 })).toEqual({ total: 20, surcharges: [] });
  });

  it("un contenant ordinaire (sans contenance) ne change rien", () => {
    expect(poidsPorteAvecContenants(items, poids, [{ id: "sac", contains: ["lingots"] }], {})).toEqual({ total: 120, surcharges: [] });
  });

  it("surchargé, le sac est rendu à l'appelant et tout pèse", () => {
    const lourd: InventoryItem[] = [...items.slice(0, 1), { id: "enclume", qty: 1, label: "Enclume", weight: { value: 600, unit: "lb" } }];
    expect(poidsPorteAvecContenants(lourd, poids, [{ id: "sac", contains: ["enclume"] }], { sac: 500 })).toEqual({ total: 615, surcharges: ["sac"] });
  });
});
