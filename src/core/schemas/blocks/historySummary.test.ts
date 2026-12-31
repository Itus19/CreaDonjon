import { describe, expect, it } from "vitest";
import { zPresentEtat, zResumeFigure, zResumeLieu, zResumeRancune } from "./historySummary";

describe("l'identifiant d'une guerre nomme tous ses camps", () => {
  // Vu sur Anteau, savoirs vivants : douze États à la même guerre, et la partie ne se créait pas.
  const camps = Array.from({ length: 40 }, (_, k) => `x--${100 + k}-b-${300 + k}`);
  const guerre = `war_end:57:${camps.join("+")}`;

  it("à quarante États, il se garde partout où le résumé le cite", () => {
    expect(guerre.length).toBeGreaterThan(400);
    expect(zResumeRancune.safeParse(["s-1", "s-2", null, 1, guerre]).success).toBe(true);
    expect(zResumeLieu.safeParse([0, "Le champ des Os", "b-1", 12, guerre, null, null]).success).toBe(true);
    expect(zPresentEtat.safeParse(["s-1", 0.5, guerre]).success).toBe(true);
    expect(zResumeFigure.safeParse(["Irna", 0, 0, null, null, null, null, 30, null, [guerre], 1]).success).toBe(true);
  });
});
