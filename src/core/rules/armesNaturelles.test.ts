import { describe, expect, it } from "vitest";
import { frappeAvecArmeNaturelle } from "./armesNaturelles";
import { weaponAttackAbility } from "./action";

/**
 * V4-195 — Modification d'apparence, Armes naturelles : la frappe à mains nues
 * inflige 1d6 du type de l'arme choisie (griffes, crocs, cornes, sabots), par la
 * caractéristique d'incantation quand elle vaut mieux que la Force.
 */
describe("frappeAvecArmeNaturelle", () => {
  it("1d6 du type choisi, à mains nues, par la caractéristique d'incantation", () => {
    const w = frappeAvecArmeNaturelle({ faces: 6, damageType: "piercing" }, "int");
    expect(w).toMatchObject({ damageDice: "1d6", damageType: "piercing", isRanged: false });
    expect(w.properties).toEqual(expect.arrayContaining(["unarmed", "ability:int"]));
    // Intelligence +3 contre Force +0 : l'attaque prend l'Intelligence.
    expect(weaponAttackAbility(w.properties, false, 0, 1, undefined, { int: 3 })).toBe("int");
    // Force +4 : elle reste.
    expect(weaponAttackAbility(w.properties, false, 4, 1, undefined, { int: 3 })).toBe("str");
  });

  it("sans caractéristique d'incantation, la Force seule", () => {
    expect(frappeAvecArmeNaturelle({ faces: 6, damageType: "slashing" }, undefined).properties).toEqual(["unarmed"]);
  });
});
