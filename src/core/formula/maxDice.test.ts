import { describe, expect, it } from "vitest";
import { maxDiceCounts } from "./maxDice";
import { evaluate } from "./evaluate";
import { parseFormula } from "./parser";

const rngNul = { nextInt: () => 0 };
const vaut = (texte: string, refs: Record<string, number> = {}) => evaluate(maxDiceCounts(parseFormula(texte)), refs, rngNul, "roll").value;

describe("maxDiceCounts (Guérison suprême)", () => {
  it("chaque dé vaut son maximum, les bonus fixes ne bougent pas", () => {
    expect(vaut("2d8 + 3")).toBe(19);
    expect(vaut("4d6")).toBe(24);
  });
  it("un nombre de dés en formule (Étincelle divine au niveau 13 : 3d8)", () => {
    expect(evaluate(maxDiceCounts({ op: "dice", count: { op: "ref", name: "n" }, faces: 8 }), { n: 3 }, rngNul, "roll").value).toBe(24);
  });
  it("les dés gardés seuls comptent", () => {
    expect(evaluate(maxDiceCounts({ op: "dice", count: 2, faces: 20, keep: { mode: "kh", count: 1 } }), {}, rngNul, "roll").value).toBe(20);
  });
});
