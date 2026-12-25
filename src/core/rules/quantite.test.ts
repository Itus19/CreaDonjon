import { describe, expect, it } from "vitest";
import { quantiteAvant } from "./quantite";

const lire = (texte: string, objet: string) => quantiteAvant(texte, texte.indexOf(objet));

describe("quantiteAvant (V4-86)", () => {
  it("lit un nombre juste avant l'objet", () => {
    expect(lire("j'achète deux sacs de sel", "sacs de sel")).toBe(2);
    expect(lire("j'achète deux sacs de sel", "sel")).toBe(2);
    expect(lire("je vends 12 dagues", "dagues")).toBe(12);
    expect(lire("je prends trois autres bières", "bières")).toBe(3);
    expect(lire("quatre ballots d'herbes", "herbes")).toBe(4);
  });
  it("vaut un sans nombre, et ne prend pas un nombre qui parle d'autre chose", () => {
    expect(lire("j'achète du sel", "sel")).toBe(1);
    expect(lire("j'achète un sac de sel", "sac de sel")).toBe(1);
    expect(lire("à deux, on entre et j'achète le sel", "sel")).toBe(1);
  });
  it("lit « tout », et borne une faute de frappe", () => {
    expect(lire("je vends tout le sel", "sel")).toBe("tout");
    expect(lire("je vends tous mes sacs de sel", "sacs de sel")).toBe("tout");
    expect(lire("j'achète 900 sacs de sel", "sacs de sel")).toBe(50);
  });
});
