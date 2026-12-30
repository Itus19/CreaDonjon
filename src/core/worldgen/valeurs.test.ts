import { describe, expect, it } from "vitest";
import { INTIMATE_AXES } from "./intime";
import { MORES_AXES } from "./moeurs";
import { NB_VALEURS, NOUVELLES_VALEURS, PENCHANT_DES_VALEURS, VALEURS, valeurDe, valeursDe, zValues } from "./valeurs";

describe("les valeurs d'une société — V4-270 (§1.2)", () => {
  it("vingt-huit valeurs : les six mœurs et les quatre axes de l'intime d'abord, à leur rang", () => {
    expect(NB_VALEURS).toBe(28);
    expect(VALEURS.slice(0, 6)).toEqual([...MORES_AXES]);
    expect(VALEURS.slice(6, 10)).toEqual([...INTIMATE_AXES]);
    expect(VALEURS[10]).toBe("modesty");
    expect(VALEURS[27]).toBe("concord");
    expect(new Set(VALEURS).size).toBe(28);
    expect(Object.keys(PENCHANT_DES_VALEURS).sort()).toEqual([...NOUVELLES_VALEURS].sort());
  });

  it("une ville sans valeurs nouvelles rend dix valeurs et dix-huit absentes, jamais des zéros inventés", () => {
    const v = valeursDe({ mores: [5, -3, 0, 2, 1, -10], intimates: [1, 2, 3, 4] });
    expect(v.slice(0, 10)).toEqual([0.5, -0.3, 0, 0.2, 0.1, -1, 0.1, 0.2, 0.3, 0.4]);
    expect(v.slice(10)).toEqual(new Array(18).fill(null));
    expect(valeursDe(undefined)).toEqual(new Array(28).fill(null));
  });

  it("avec ses dix-huit valeurs, chacune se lit par sa clé", () => {
    const values = zValues.parse(Array.from({ length: 18 }, (_, k) => k - 9));
    expect(valeurDe({ values }, "modesty")).toBe(-0.9);
    expect(valeurDe({ values }, "concord")).toBe(0.8);
    expect(valeurDe({ values }, "piety")).toBeNull();
    expect(zValues.safeParse([1, 2]).success).toBe(false);
  });
});
