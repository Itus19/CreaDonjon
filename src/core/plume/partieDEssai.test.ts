import { describe, expect, it } from "vitest";
import { jouerLEssai } from "./partieDEssai";

describe("la partie d'essai", () => {
  const partie = jouerLEssai(7, 400);

  it("se rejoue à l'identique, et une autre graine donne une autre partie", () => {
    expect(jouerLEssai(7, 400)).toEqual(partie);
    expect(jouerLEssai(8, 400)).not.toEqual(partie);
  });

  it("change de lieu, fait parler les gens et ne laisse aucune case vide", () => {
    expect(new Set(partie.map((t) => t.lieu)).size).toBeGreaterThan(5);
    expect(partie.filter((t) => t.replique).length).toBeGreaterThan(40);
    for (const t of partie) expect(`${t.texte ?? ""}|${t.replique?.texte ?? ""}`).not.toMatch(/[{}]|undefined| {2}/);
  });
});
