import { describe, expect, it } from "vitest";
import { allureDe, apresLePas, choisirAllure, cleDuTour, elanParDefaut, maniereDuPas, porteeAffichee } from "./allureDuTour";

describe("V4-182 — l'allure choisie dans la capsule du tour", () => {
  it("revient à « Marcher » au tour suivant", () => {
    const t1 = cleDuTour({ round: 1, turnIndex: 0 });
    choisirAllure("p1", t1, { allure: "escalade" });
    expect(allureDe("p1", t1).allure).toBe("escalade");
    expect(allureDe("p1", cleDuTour({ round: 2, turnIndex: 0 })).allure).toBe("marche");
  });
  it("envoie l'allure et le saut au pas, puis referme « Sauter… »", () => {
    const t = cleDuTour({ round: 3, turnIndex: 1 });
    expect(maniereDuPas("p2", t)).toEqual({});
    choisirAllure("p2", t, { allure: "vol", saut: { genre: "longueur", elan: true } });
    expect(maniereDuPas("p2", t)).toEqual({ allure: "vol", saut: { genre: "longueur", elan: true } });
    apresLePas("p2", t);
    expect(maniereDuPas("p2", t)).toEqual({ allure: "vol" });
  });
  it("la portée et l'élan d'office", () => {
    expect(porteeAffichee({ long: 15, high: 5 }, "longueur", true)).toBe(4.5);
    expect(elanParDefaut(3)).toBe(true);
    expect(elanParDefaut(1.5)).toBe(false);
  });
});
