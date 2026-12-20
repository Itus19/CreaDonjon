import { describe, expect, it } from "vitest";
import { phrasesDEtat } from "./phrasesDEtat";
import { SRD_CONDITION_EFFECTS } from "@/src/core/rules/etats";

describe("phrasesDEtat", () => {
  it("dit ce que fait À terre", () => {
    expect(phrasesDEtat(SRD_CONDITION_EFFECTS.prone!)).toEqual(["Désavantage à ses jets d'attaque.", "Contre lui : avantage à 1,5 m ou moins ; désavantage au-delà."]);
  });

  it("dit ce que fait Paralysé, sans répéter Neutralisé qu'il inclut", () => {
    expect(phrasesDEtat(SRD_CONDITION_EFFECTS.paralyzed!)).toEqual([
      "Vitesse 0.",
      "Échec automatique aux sauvegardes de Force et de Dextérité.",
      "Contre lui : avantage à toutes les attaques ; un coup porté à 1,5 m ou moins est critique.",
    ]);
  });

  it("regroupe les six tests et dit le lien à la source", () => {
    expect(phrasesDEtat(SRD_CONDITION_EFFECTS.poisoned!)).toContain("Désavantage à tous les tests de caractéristique.");
    expect(phrasesDEtat(SRD_CONDITION_EFFECTS.charmed!)).toEqual([
      "Ne peut pas attaquer la source ni la viser d'un effet nuisible.",
      "La source a l'avantage à ses tests sociaux contre lui.",
    ]);
  });

  it("couvre chaque état du SRD en briques d'au moins une phrase", () => {
    for (const [cle, etat] of Object.entries(SRD_CONDITION_EFFECTS)) {
      if (cle === "incapacitated" || etat.conditions.length === 0) expect(phrasesDEtat(etat).length, cle).toBeGreaterThan(0);
    }
  });
});

describe("V4-118 (H9) — l'état à niveaux", () => {
  it("l'Épuisement dit son malus par niveau, sa mort et son repos", () => {
    expect(phrasesDEtat(SRD_CONDITION_EFFECTS.exhaustion!)).toEqual(["Par niveau : −2 à chaque test d20, 1,5 m de Vitesse ; 6 niveaux au plus, la mort au 6e.", "Un repos long retire un niveau."]);
  });
});
