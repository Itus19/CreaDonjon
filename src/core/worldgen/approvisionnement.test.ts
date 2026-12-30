import { describe, expect, it } from "vitest";
import { offreDe, prixDeLAccord, refuseDeVendre } from "./approvisionnement";

describe("ce qu'on donne contre un convoi (V4-279)", () => {
  it("un ami vend au prix, un hostile au double, et un affamé paie plus", () => {
    const ami = prixDeLAccord({ relation: 1, affame: false });
    expect(prixDeLAccord({ relation: -1, affame: false })).toBeCloseTo(2 * ami);
    expect(prixDeLAccord({ relation: 1, affame: true })).toBeGreaterThan(ami);
  });

  it("l'acheteur offre la première chose qu'il a : une denrée, des pièces, une dette, sa liberté ; sinon rien", () => {
    const t = { prix: 0.1, troc: true, tresor: 1, credit: true, seSoumettrait: true };
    expect(offreDe(t)).toBe("barter");
    expect(offreDe({ ...t, prix: 0.2 })).toBe("coin");
    expect(offreDe({ ...t, troc: false, tresor: 0 })).toBe("credit");
    expect(offreDe({ ...t, troc: false, tresor: 0, credit: false })).toBe("submission");
    expect(offreDe({ prix: 0.1, troc: false, tresor: 0, credit: false, seSoumettrait: false })).toBeNull();
  });

  it("qui aime la force ne vend pas à un voisin affamé et plus faible", () => {
    const t = { affame: true, gout: 0.8, forceVendeur: 2, forceAcheteur: 1 };
    expect(refuseDeVendre(t)).toBe(true);
    for (const autre of [{ affame: false }, { gout: 0 }, { forceAcheteur: 3 }]) expect(refuseDeVendre({ ...t, ...autre })).toBe(false);
  });
});
