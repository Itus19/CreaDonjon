import { describe, expect, it } from "vitest";
import { passage, zJeton } from "./passage";

describe("ce qui passe d'un côté à l'autre (V5-73, V5-74)", () => {
  const travaux = passage<string>("essai-travail", 1000);
  const colis = passage<string>("essai-colis", 1000);

  it("regarder ne prend pas : la page d'avancement se recharge sans rien perdre", () => {
    const jeton = travaux.deposer("où ça en est");
    expect(zJeton.safeParse(jeton).success).toBe(true);
    expect([travaux.regarder(jeton), travaux.regarder(jeton), travaux.prendre(jeton), travaux.regarder(jeton)]).toEqual(["où ça en est", "où ça en est", "où ça en est", null]);
  });

  it("un jeton ne vaut que pour son genre, et s'éteint", () => {
    const jeton = travaux.deposer("x");
    expect(colis.regarder(jeton)).toBeNull();
    expect(travaux.regarder(jeton, Date.now() + 2000)).toBeNull();
  });
});
