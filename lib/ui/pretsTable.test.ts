import { describe, expect, it } from "vitest";
import { pretsARappeler } from "./pretsTable";

const usage = (once: Record<string, string>, reaction_at: string | null = null) => ({ reaction_at, once });

describe("V4-67 (table) — les actions préparées rappelées au MJ", () => {
  // Ordre du tour : Garin (0), le bandit (1). Garin a préparé à son tour du round 2 (« 2:0 »).
  const lignes = [
    { id: "garin", label: "Garin", is_ally: true, hp_current: 14, turn_usage: usage({ "pret:approche:attaque": "2:0" }) },
    { id: "bandit", label: "le bandit", is_ally: false, hp_current: 11, turn_usage: usage({}) },
  ];

  it("pendant le tour d'un ennemi, la préparation de Garin se rappelle", () => {
    expect(pretsARappeler(lignes, { round: 2, turn_index: 1, status: "running" })).toEqual([{ holderId: "garin", holder: "Garin", declencheur: "approche", action: "attaque" }]);
  });

  it("pendant son propre tour suivant, elle est perdue ; réaction prise ou à terre, rien", () => {
    expect(pretsARappeler(lignes, { round: 3, turn_index: 0, status: "running" })).toEqual([]);
    expect(pretsARappeler(lignes, { round: 3, turn_index: 1, status: "running" })).toEqual([]);
    const prise = [{ ...lignes[0]!, turn_usage: usage({ "pret:approche:attaque": "2:0" }, "2:1") }, lignes[1]!];
    expect(pretsARappeler(prise, { round: 2, turn_index: 1, status: "running" })).toEqual([]);
    const aTerre = [{ ...lignes[0]!, hp_current: 0 }, lignes[1]!];
    expect(pretsARappeler(aTerre, { round: 2, turn_index: 1, status: "running" })).toEqual([]);
  });
});
