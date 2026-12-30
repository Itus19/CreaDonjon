import { describe, expect, it } from "vitest";
import { METIERS_IMPURS, PORTES_DU_SECOURS } from "@/src/core/worldgen/travail";
import { METIER_IMPUR_FR, PORTE_FR, phraseDuSecours, phraseDuTravail } from "./travailFr";

describe("le travail dit en mots", () => {
  it("dit les deux secteurs qui font vivre la ville, le plus lourd d'abord", () => {
    const phrase = phraseDuTravail(
      {
        land: { owner: "house", bond: "tenancy", wage_setter: "custom", entry: "open" },
        workshops: { owner: "guild", bond: "apprenticeship", wage_setter: "guild", entry: "guild_closed" },
        trade: { owner: "self", bond: "own_account", wage_setter: "market", entry: "open" },
      },
      { land: 4, wilds: 0, mines: 0, workshops: 2, trade: 1 },
    );
    expect(phrase).toBe("La terre est aux maisons et se travaille à part de fruits ; les ateliers sont à la guilde, et on n'y entre qu'en apprentissage.");
    expect(phraseDuTravail({}, { land: 0, wilds: 0, mines: 0, workshops: 0, trade: 0 })).toBeNull();
  });

  it("nomme les portes du secours, et chaque porte et chaque métier impur a ses mots", () => {
    expect(phraseDuSecours(["kin", "alms"])).toBe("Qui n'a plus rien peut compter sur les siens et l'aumône.");
    expect(phraseDuSecours([])).toBeNull();
    for (const p of PORTES_DU_SECOURS) expect(PORTE_FR[p].nom.length).toBeGreaterThan(0);
    for (const m of METIERS_IMPURS) expect(METIER_IMPUR_FR[m].length).toBeGreaterThan(0);
  });
});
