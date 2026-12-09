import { describe, expect, it } from "vitest";
import { usagesParNiveau } from "./usageTable";
import type { FormulaNode } from "../formula/ast";

const ref = (name: string): FormulaNode => ({ op: "ref", name });
const num = (value: number): FormulaNode => ({ op: "num", value });

describe("usagesParNiveau", () => {
  it("tabule un maximum qui suit le bonus de maîtrise (Souffle draconique)", () => {
    expect(usagesParNiveau(ref("proficiency"))).toEqual([
      { level: 1, value: 2 },
      { level: 5, value: 3 },
      { level: 9, value: 4 },
      { level: 13, value: 5 },
      { level: 17, value: 6 },
    ]);
  });

  it("part du niveau qui accorde l'aptitude", () => {
    const fougue: FormulaNode = { op: "min", args: [num(2), { op: "add", args: [num(1), { op: "floor", args: [{ op: "div", args: [ref("class.level"), num(17)] }] }] }] };
    expect(usagesParNiveau(fougue, 2)).toEqual([
      { level: 2, value: 1 },
      { level: 17, value: 2 },
    ]);
  });

  it("ne tabule ni une valeur fixe, ni une formule qui lit une caractéristique ou une colonne", () => {
    expect(usagesParNiveau(num(1))).toBeNull();
    expect(usagesParNiveau(ref("ability.cha"))).toBeNull();
    expect(usagesParNiveau(ref("column.class_specific_rage_count"))).toBeNull();
  });
});
