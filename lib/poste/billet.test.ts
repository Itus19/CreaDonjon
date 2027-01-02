import { describe, expect, it } from "vitest";
import { pageDuCote, prendreLeBillet, tirerUnBillet } from "./billet";

const PERSONNE = { id: "11111111-1111-4111-8111-111111111111", email: "a@exemple.fr", nom: "Ada" };

describe("le billet vers la machine (V5-72)", () => {
  it("sert une fois", () => {
    const billet = tirerUnBillet(PERSONNE);
    expect(prendreLeBillet(billet)).toEqual(PERSONNE);
    expect(prendreLeBillet(billet)).toBeNull();
  });

  it("ne sert plus au bout de trente secondes, et un billet inventé ne sert jamais", () => {
    const billet = tirerUnBillet(PERSONNE, 1000);
    expect(prendreLeBillet(billet, 31_000)).toBeNull();
    expect(prendreLeBillet("0".repeat(64))).toBeNull();
  });

  it("ne mène qu'à une page du même côté", () => {
    const origine = "http://solo.localhost:4000";
    expect(pageDuCote("/nouvelle-partie?monde=x", origine).href).toBe(`${origine}/nouvelle-partie?monde=x`);
    for (const ailleurs of [null, "//pirate.example", "/\\pirate.example", "https://pirate.example/", "http://127.0.0.1:4000/", "javascript:alert(1)"]) expect(pageDuCote(ailleurs, origine).href).toBe(`${origine}/`);
  });
});
