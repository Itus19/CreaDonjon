import { describe, expect, it } from "vitest";
import { armeAImpregner, lieAUneArme } from "./armeImpregnee";
import type { Modifier } from "../schemas/rule-blocks/primitives";

/** V4-192 (Arme magique) — l'arme à laquelle se lie un effet « avec cette arme » quand personne ne l'a choisie. */
describe("armeAImpregner", () => {
  const armes = new Set(["longsword", "longbow"]);
  it("la première arme équipée tenue en main, à distance comprise", () => {
    const items = [
      { id: "a", qty: 1, equipped: true, slot: "body", ref: { kind: "rule", key: "chain-mail" } },
      { id: "b", qty: 1, equipped: true, slot: "main_hand", ref: { kind: "rule", key: "longbow" } },
      { id: "c", qty: 1, equipped: true, slot: "off_hand", ref: { kind: "rule", key: "longsword" } },
    ];
    expect(armeAImpregner(items, armes)).toBe("b");
  });
  it("aucune : une arme au fourreau ne compte pas", () => {
    expect(armeAImpregner([{ id: "c", qty: 1, equipped: false, ref: { kind: "rule", key: "longsword" } }], armes)).toBeNull();
  });
});

describe("lieAUneArme", () => {
  it("vrai si l'un de ses modificateurs ne vaut qu'avec cette arme", () => {
    const avecLArme: Modifier = { target: "attack.weapon", op: "add", value: 1, when: { this_item: true } };
    const ca: Modifier = { target: "ac", op: "add", value: 2 };
    expect(lieAUneArme([avecLArme])).toBe(true);
    expect(lieAUneArme([ca])).toBe(false);
  });
});
