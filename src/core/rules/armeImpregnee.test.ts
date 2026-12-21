import { describe, expect, it } from "vitest";
import { armeALier, armeAImpregner, lieAUneArme } from "./armeImpregnee";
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

describe("armeALier — V4-195 (Crosse des druides)", () => {
  const armes = new Set(["club", "quarterstaff", "longsword"]);
  const epee = { id: "e", qty: 1, equipped: true, slot: "main_hand", ref: { kind: "rule", key: "longsword" } };
  const baton = { id: "b", qty: 1, equipped: true, slot: "off_hand", ref: { kind: "rule", key: "quarterstaff" } };
  it("prend l'arme tenue parmi celles que l'effet nomme, pas la première tenue", () => {
    expect(armeALier({ modifiers: [], armesTenues: ["club", "quarterstaff"] }, [epee, baton], armes)).toBe("b");
  });
  it("rend null sans gourdin ni bâton en main", () => {
    expect(armeALier({ modifiers: [], held_weapon: ["club", "quarterstaff"] }, [epee], armes)).toBeNull();
  });
  it("ne lie rien à un effet qui ne nomme ni n'exige d'arme", () => {
    expect(armeALier({ modifiers: [] }, [epee], armes)).toBeUndefined();
  });
  it("garde la première arme tenue pour un effet « avec cette arme »", () => {
    expect(armeALier({ modifiers: [{ when: { this_item: true as const } }] }, [epee, baton], armes)).toBe("e");
  });
});
