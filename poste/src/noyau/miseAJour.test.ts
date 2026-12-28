import { describe, expect, it } from "vitest";
import { installer, proposer } from "./miseAJour";

describe("proposer une mise à jour (V4-6)", () => {
  it("dit la version et ce que le téléchargement pèse, quand on le sait", () => {
    expect(proposer("0.2.0", 140_300_000)).toMatchObject({ titre: "La version 0.2.0 est disponible", phrase: expect.stringContaining("(140 Mo)") });
    expect(proposer("0.2.0").phrase).not.toContain("Mo");
  });

  it("ne force jamais : refuser installe à la fermeture", () => {
    expect(installer("0.2.0")).toMatchObject({ non: "À la fermeture" });
  });
});
