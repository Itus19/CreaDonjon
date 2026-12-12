import { describe, expect, it } from "vitest";
import { rngDeLaTable, zDesDeLaTable } from "./deLaTable";
import { SeededRng } from "./rng";
import { rollDice } from "./roll";
import { resolveAttackRoll, resolveDamageRoll } from "@/src/core/rules/action";

const repli = new SeededRng(7);

describe("rngDeLaTable (V4-159)", () => {
  it("sert les dés saisis, dans l'ordre, quand les faces correspondent", () => {
    const rng = rngDeLaTable([{ faces: 6, value: 2 }, { faces: 6, value: 5 }], repli);
    expect(rollDice(2, 6, rng).rolls).toEqual([2, 5]);
    expect(rng.servis()).toEqual([{ faces: 6, value: 2 }, { faces: 6, value: 5 }]);
    expect(rng.restants()).toEqual([]);
  });

  it("lance par l'app les dés en plus (Bénédiction) une fois les dés saisis épuisés", () => {
    const rng = rngDeLaTable([{ faces: 20, value: 14 }], repli);
    const jet = resolveAttackRoll({ abilityMod: 4, proficiencyBonus: 3, proficient: true, advantage: "normal", bonusDice: [{ count: 1, faces: 4, label: "Bénédiction", source: "bless" }] }, rng);
    expect(jet.trace[0]?.value).toBe(14);
    expect(jet.total).toBeGreaterThanOrEqual(14 + 7 + 1);
    expect(jet.total).toBeLessThanOrEqual(14 + 7 + 4);
    expect(rng.servis()).toHaveLength(1);
  });

  it("14 saisi + 7 donne 21 ; 20 est un critique, 1 un échec critique", () => {
    const att = (v: number) => resolveAttackRoll({ abilityMod: 4, proficiencyBonus: 3, proficient: true, advantage: "normal" }, rngDeLaTable([{ faces: 20, value: v }], repli));
    expect(att(14).total).toBe(21);
    expect(att(20).isCritical).toBe(true);
    expect(att(1).isCriticalFail).toBe(true);
  });

  it("avec l'avantage, deux d20 saisis : le plus haut est gardé", () => {
    const jet = resolveAttackRoll({ abilityMod: 0, proficiencyBonus: 0, proficient: false, advantage: "advantage" }, rngDeLaTable([{ faces: 20, value: 3 }, { faces: 20, value: 17 }], repli));
    expect(jet.total).toBe(17);
  });

  it("un dé d'une autre forme n'est pas pris par erreur ; il reste en trop", () => {
    const rng = rngDeLaTable([{ faces: 8, value: 8 }], repli);
    const d = resolveDamageRoll({ formula: "1d6", critical: false }, rng);
    expect(d.total).toBeGreaterThanOrEqual(1);
    expect(rng.servis()).toEqual([]);
    expect(rng.restants()).toEqual([{ faces: 8, value: 8 }]);
  });

  it("le critique : les dés doublés se saisissent tous", () => {
    const rng = rngDeLaTable([{ faces: 8, value: 3 }, { faces: 8, value: 6 }], repli);
    const d = resolveDamageRoll({ formula: "1d8", abilityMod: 3, critical: true }, rng);
    expect(d.total).toBe(3 + 6 + 3);
  });
});

describe("zDesDeLaTable", () => {
  it("refuse une valeur hors bornes", () => {
    expect(zDesDeLaTable.safeParse([{ faces: 20, value: 21 }]).success).toBe(false);
    expect(zDesDeLaTable.safeParse([{ faces: 6, value: 0 }]).success).toBe(false);
    expect(zDesDeLaTable.safeParse([{ faces: 7, value: 3 }]).success).toBe(false);
    expect(zDesDeLaTable.safeParse([{ faces: 6, value: 6 }]).success).toBe(true);
  });
});
