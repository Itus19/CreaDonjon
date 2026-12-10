import { describe, expect, it } from "vitest";
import { reactionsDuCombat } from "./offresReaction";

describe("V4-109 — les réactions offertes à la table", () => {
  const combat = { round: 2, turn_index: 1, status: "running" };
  it("lit l'offre du tour en cours sous la ligne de qui peut réagir", () => {
    const lignes = [
      { id: "pj", label: "Kaëlis", turn_usage: { reaction_at: null, once: { "reaction:berserker-retaliation:orc": "2:1", "reaction:berserker-retaliation:vieux": "1:0" } } },
      { id: "orc", label: "L'orc", turn_usage: null },
    ];
    expect(reactionsDuCombat(lignes, combat)).toEqual([{ reactorId: "pj", sourceId: "orc", regle: "berserker-retaliation", reacteur: "Kaëlis", source: "L'orc" }]);
  });
  it("rien hors d'un combat en cours, ni pour une source partie", () => {
    const lignes = [{ id: "pj", label: "Kaëlis", turn_usage: { reaction_at: null, once: { "reaction:berserker-retaliation:parti": "2:1" } } }];
    expect(reactionsDuCombat(lignes, combat)).toEqual([]);
    expect(reactionsDuCombat(lignes, { ...combat, status: "paused" })).toEqual([]);
  });
});
