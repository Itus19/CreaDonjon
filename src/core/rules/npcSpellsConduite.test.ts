import { describe, expect, it } from "vitest";
import { ordreDuPnj, sortDuTour, type SortJouable } from "./npcSpells";

const injonction = [
  { variant: null, order: "halt" as const },
  { variant: "approach", order: "approach" as const },
  { variant: "drop", order: "drop" as const },
  { variant: "flee", order: "flee" as const },
  { variant: "grovel", order: "grovel" as const },
];

describe("ordreDuPnj — V4-114 (C18), l'ordre qu'un PNJ donne selon son but", () => {
  it("qui veut vaincre fait tomber sa cible (« À terre »)", () => {
    expect(ordreDuPnj("vaincre", injonction)).toEqual({ variant: "grovel", order: "grovel" });
  });
  it("qui défend quelqu'un éloigne la menace (« Fuis »)", () => {
    expect(ordreDuPnj("defendre", injonction)).toEqual({ variant: "flee", order: "flee" });
  });
  it("qui pille fait lâcher ce que la cible tient", () => {
    expect(ordreDuPnj("piller", injonction)).toEqual({ variant: "drop", order: "drop" });
  });
  it("Suggestion : qui veut arrêter le combat demande de cesser de se battre", () => {
    expect(ordreDuPnj("arreter", [{ variant: "no_attack", order: "no_attack" }, { variant: "flee", order: "flee" }])).toEqual({ variant: "no_attack", order: "no_attack" });
  });
  it("sans ordre offert (Confusion, tirée sur sa table) : aucun choix", () => {
    expect(ordreDuPnj("vaincre", [])).toBeNull();
  });
  it("un ordre qui ne sert pas son but n'est jamais donné (« Approche » seul)", () => {
    expect(ordreDuPnj("vaincre", [{ variant: "approach", order: "approach" }])).toBeNull();
  });
});

describe("sortDuTour — V4-114, un sort qui impose une conduite", () => {
  const injonctionJouable: SortJouable = { key: "command", usages: 2, utilises: 0, moyenne: 0, impose: false, conduite: true };
  const trait: SortJouable = { key: "fire-bolt", usages: null, utilises: 0, moyenne: 5.5, impose: false };
  it("passe d'abord tant que la cible ne suit aucun ordre", () => {
    expect(sortDuTour({ sorts: [trait, injonctionJouable], moyenneArme: null, cibleSousConduite: false })).toBe("command");
  });
  it("n'est pas relancé sur une cible qui suit déjà un ordre", () => {
    expect(sortDuTour({ sorts: [trait, injonctionJouable], moyenneArme: null, cibleSousConduite: true })).toBe("fire-bolt");
  });
  it("sans savoir ce que porte la cible, il ne passe pas", () => {
    expect(sortDuTour({ sorts: [injonctionJouable], moyenneArme: null })).toBeNull();
  });
  it("épuisé, il ne passe plus", () => {
    expect(sortDuTour({ sorts: [{ ...injonctionJouable, utilises: 2 }], moyenneArme: null, cibleSousConduite: false })).toBeNull();
  });
});
