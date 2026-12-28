import { describe, expect, it } from "vitest";
import type { Mores } from "./moeurs";
import { eligiblesDesMoeurs, loiDesMoeurs, phraseDuTrone, phraseDuTrouble } from "./succession";

const N = 400;
const part = (vrai: (u: number) => boolean) => Array.from({ length: N }, (_, k) => (vrai((k + 0.5) / N) ? 1 : 0) as number).reduce((a, b) => a + b, 0) / N;
const LIBRE: Mores = [6, 9, 0, 0, 0, -3];
const TRADITION: Mores = [-8, -8, 0, 0, 0, 0];
const SOLIDAIRE: Mores = [-5, 0, 0, 0, 9, 0];

describe("les lois de succession (V4-44)", () => {
  it("suivent les mœurs : la liberté élit, la tradition garde l'aînesse, l'entraide partage", () => {
    const de = (m: Mores, loi: string) => part((u) => loiDesMoeurs(m, u) === loi);
    expect(de(LIBRE, "election")).toBeGreaterThan(2 * de(TRADITION, "election"));
    expect(de(TRADITION, "primogeniture")).toBeGreaterThan(2 * de(LIBRE, "primogeniture"));
    expect(de(SOLIDAIRE, "partition")).toBeGreaterThan(de(LIBRE, "partition"));
    // Aucune société n'est condamnée à une seule loi.
    for (const loi of ["primogeniture", "partition", "election", "designation"]) expect(de(LIBRE, loi)).toBeGreaterThan(0);
  });

  it("une société fermée réserve plus souvent le trône, aux hommes comme aux femmes", () => {
    const de = (m: Mores, qui: string) => part((u) => eligiblesDesMoeurs(m, u) === qui);
    expect(de(TRADITION, "all")).toBeLessThan(de(LIBRE, "all"));
    expect(de(TRADITION, "men")).toBeCloseTo(de(TRADITION, "women"), 1);
  });

  it("se disent en une phrase, avec le trouble en cours", () => {
    expect(phraseDuTrone({ law: "primogeniture", heirs: "women" })).toBe("Le trône va à l'aînesse, et seules les femmes règnent.");
    expect(phraseDuTrouble({ law: "election", heirs: "all", trouble: { kind: "crisis", since: 1200, reason: "disputed_vote", source: "x" } })).toBe("Le trône est disputé depuis l'an 1200 : le vote est contesté.");
    expect(phraseDuTrouble({ law: "election", heirs: "all" })).toBeNull();
  });
});
