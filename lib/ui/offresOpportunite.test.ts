import { describe, expect, it } from "vitest";
import { offresDuCombat } from "./offresOpportunite";

describe("V4-65 (table) — les offres d'attaque d'opportunité du suivi du MJ", () => {
  const lignes = [
    { id: "lk", label: "Kaëlis", turn_usage: { reaction_at: null, once: { "opportunite:lg": "2:0", "opportunite:parti": "2:0" } } },
    { id: "lg", label: "le gobelin", turn_usage: { reaction_at: null, once: { "opportunite:lk": "1:4" } } },
  ];

  it("celles du tour en cours, avec les noms ; une offre périmée ou dont le partant n'est plus là ne s'affiche pas", () => {
    expect(offresDuCombat(lignes, { round: 2, turn_index: 0, status: "running" })).toEqual([{ reactorId: "lk", moverId: "lg", attaquant: "Kaëlis", partant: "le gobelin" }]);
  });

  it("rien hors d'un combat en cours", () => {
    expect(offresDuCombat(lignes, { round: 2, turn_index: 0, status: "paused" })).toEqual([]);
  });
});
